//! The pseudo-terminal where `claude` runs. One session at a time; every process it starts dies
//! with it, and with Crivo, however Crivo ends.

use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::sync::atomic::{AtomicU32, Ordering};
use std::sync::mpsc::{Sender, channel};

use portable_pty::{CommandBuilder, MasterPty, PtySize, native_pty_system};
use tauri::ipc::{Channel, InvokeResponseBody};
use tauri::{AppHandle, Manager, State};

use crate::hooks::{Event, Hooks};

/// What Tauri keeps between calls: the running session, if any.
#[derive(Default)]
pub struct Terminal {
    session: Mutex<Option<Session>>,
    hooks: Hooks,
}

/// The file handed to `--settings`, there as long as its session.
struct Settings(PathBuf);

impl Drop for Settings {
    fn drop(&mut self) {
        let _ = std::fs::remove_file(&self.0);
    }
}

impl Settings {
    /// In Crivo's own folder: nothing is written to the user's settings or the repository's.
    fn write(app: &AppHandle, id: u32, json: &str) -> Option<Self> {
        let folder = app.path().app_local_data_dir().ok()?;
        std::fs::create_dir_all(&folder).ok()?;
        let path = folder.join(format!("hooks-{}-{id}.json", std::process::id()));
        std::fs::write(&path, json).ok()?;
        Some(Settings(path))
    }
}

struct Session {
    id: u32,
    // A Windows job object: closing its handle kills every process in it, children included.
    // First, as fields are dropped in this order: the processes end before their terminal closes.
    _job: win32job::Job,
    // What is typed goes to a thread that writes it: a write blocks while `claude` does not read.
    input: Sender<String>,
    master: Box<dyn MasterPty + Send>,
    _settings: Option<Settings>,
}

impl Terminal {
    /// Crivo is leaving: what it holds is not dropped then, and the settings file would stay.
    /// The processes end by themselves, with the job.
    pub fn quit(&self) {
        if let Some(session) = self.session.lock().unwrap().as_mut() {
            session._settings = None;
        }
    }

    /// Ends the session, if there is one, without waiting for it.
    pub fn end(&self) {
        let session = self.session.lock().unwrap().take();
        std::thread::spawn(move || drop(session));
    }

    /// The session, if it is still the one with this `id`.
    fn take(&self, id: u32) -> Option<Session> {
        self.session
            .lock()
            .unwrap()
            .take_if(|session| session.id == id)
    }
}

/// The first of `names` in `folders`, taking the folders in order.
fn find_program(folders: impl IntoIterator<Item = PathBuf>, names: &[&str]) -> Option<PathBuf> {
    folders
        .into_iter()
        // A relative one would be looked up from the current folder.
        .filter(|folder| folder.is_absolute())
        .flat_map(|folder| names.iter().map(move |name| folder.join(name)))
        .find(|path| path.is_file())
}

/// `claude`, on the PATH or where its installer puts it.
fn claude() -> Option<PathBuf> {
    let path = std::env::var_os("PATH").unwrap_or_default();
    let home = std::env::var_os("USERPROFILE").map(|home| PathBuf::from(home).join(".local/bin"));
    let folders = std::env::split_paths(&path).chain(home);
    find_program(folders, &["claude.exe", "claude.cmd"])
}

/// How to run what was found, in `folder`.
fn launch(
    program: PathBuf,
    folder: &Path,
    settings: Option<&Path>,
) -> Result<CommandBuilder, String> {
    // The pseudo-terminal would start in the home folder instead, without a word.
    if !folder.is_dir() {
        let gone = folder.display();
        return Err(format!(
            "Claude Code did not start: {gone} is not a folder any more."
        ));
    }
    let is_script = program
        .extension()
        .is_none_or(|extension| extension != "exe");
    // What `cmd` cuts a script's arguments at, when no space puts them in quotes. The path holds
    // the user's name; without the settings, the sidebar only shows Claude Code.
    let cut = |path: &Path| {
        let path = path.to_string_lossy();
        !path.contains(' ') && path.contains(['&', '^'])
    };
    let settings = settings.filter(|path| !is_script || !cut(path));
    let mut command = if is_script {
        script(&program)
    } else {
        CommandBuilder::new(program)
    };
    if let Some(settings) = settings {
        command.arg("--settings");
        command.arg(settings);
    }
    command.cwd(folder);
    command.env("COLORTERM", "truecolor");
    Ok(command)
}

/// npm installs a script, which only the command interpreter can run.
fn script(program: &Path) -> CommandBuilder {
    let mut command = CommandBuilder::new(std::env::var_os("ComSpec").unwrap_or("cmd.exe".into()));
    // Named without its folder, which `cmd` would cut at a `&`: it is found on the PATH.
    let mut path = program.parent().unwrap_or(program).as_os_str().to_owned();
    if let Some(rest) = command.get_env("PATH") {
        path.push(";");
        path.push(rest);
    }
    command.env("PATH", path);
    // Or `cmd` would first run what the opened folder holds: a `claude.cmd`, or the `node`
    // that the script asks for.
    command.env("NoDefaultCurrentDirectoryInExePath", "1");
    command.args(["/c", "call"]);
    command.arg(program.file_name().unwrap_or(program.as_os_str()));
    command
}

fn size(cols: u16, rows: u16) -> PtySize {
    PtySize {
        cols: cols.max(1),
        rows: rows.max(1),
        pixel_width: 0,
        pixel_height: 0,
    }
}

fn start(
    app: AppHandle,
    folder: String,
    (cols, rows): (u16, u16),
    output: Channel<InvokeResponseBody>,
    ended: Channel<()>,
    events: Channel<Event>,
) -> Result<u32, String> {
    static NEXT: AtomicU32 = AtomicU32::new(1);
    let program =
        claude().ok_or("Claude Code is not installed: the claude command was not found.")?;
    let id = NEXT.fetch_add(1, Ordering::Relaxed);
    let settings = app
        .state::<Terminal>()
        .hooks
        .settings(events)
        .and_then(|json| Settings::write(&app, id, &json));
    let file = settings.as_ref().map(|settings| settings.0.as_path());
    let command = launch(program, Path::new(&folder), file)?;

    let failed = |error: &dyn std::fmt::Display| format!("Claude Code did not start: {error}");
    let pair = native_pty_system()
        .openpty(size(cols, rows))
        .map_err(|error| failed(&error))?;
    let mut limits = win32job::ExtendedLimitInfo::new();
    limits.limit_kill_on_job_close();
    let job = win32job::Job::create_with_limit_info(&limits).map_err(|error| failed(&error))?;
    let mut child = pair
        .slave
        .spawn_command(command)
        .map_err(|error| failed(&error))?;
    let assigned = match child.as_raw_handle() {
        Some(handle) => job.assign_process(handle as isize),
        None => Ok(()),
    };
    if let Err(error) = assigned {
        // Without the job it could be left running after Crivo.
        let _ = child.kill();
        return Err(failed(&error));
    }
    let mut reader = pair
        .master
        .try_clone_reader()
        .map_err(|error| failed(&error))?;
    let mut writer = pair.master.take_writer().map_err(|error| failed(&error))?;
    let (input, typed) = channel::<String>();

    let session = Session {
        id,
        _job: job,
        input,
        master: pair.master,
        _settings: settings,
    };
    // The one before, if any, is dropped here, outside the lock: it dies now.
    let previous = app
        .state::<Terminal>()
        .session
        .lock()
        .unwrap()
        .replace(session);
    drop(previous);

    // Ends when the session is dropped and its sender with it.
    std::thread::spawn(move || {
        for data in typed {
            if writer.write_all(data.as_bytes()).is_err() || writer.flush().is_err() {
                break;
            }
        }
    });
    std::thread::spawn(move || {
        let mut buffer = [0u8; 16 * 1024];
        while let Ok(read) = reader.read(&mut buffer) {
            // `Raw` crosses to the interface as bytes, not as a list of numbers.
            if read == 0
                || output
                    .send(InvokeResponseBody::Raw(buffer[..read].to_vec()))
                    .is_err()
            {
                break;
            }
        }
    });
    std::thread::spawn(move || {
        let _ = child.wait();
        drop(app.state::<Terminal>().take(id));
        let _ = ended.send(());
    });
    Ok(id)
}

/// Starts `claude` in `folder`, ending the session there was. `ended` is told when it exits.
#[tauri::command]
pub async fn terminal_start(
    app: AppHandle,
    folder: String,
    cols: u16,
    rows: u16,
    output: Channel<InvokeResponseBody>,
    ended: Channel<()>,
    events: Channel<Event>,
) -> Result<u32, String> {
    let size = (cols, rows);
    tauri::async_runtime::spawn_blocking(move || start(app, folder, size, output, ended, events))
        .await
        .map_err(|error| error.to_string())?
}

#[tauri::command]
pub fn terminal_write(terminal: State<Terminal>, id: u32, data: String) {
    if let Some(session) = terminal
        .session
        .lock()
        .unwrap()
        .as_ref()
        .filter(|session| session.id == id)
    {
        let _ = session.input.send(data);
    }
}

#[tauri::command]
pub fn terminal_resize(terminal: State<Terminal>, id: u32, cols: u16, rows: u16) {
    if let Some(session) = terminal
        .session
        .lock()
        .unwrap()
        .as_ref()
        .filter(|session| session.id == id)
    {
        let _ = session.master.resize(size(cols, rows));
    }
}

/// `async`: closing a pseudo-terminal can wait for its output to be read.
#[tauri::command]
pub async fn terminal_stop(app: AppHandle, id: u32) {
    drop(app.state::<Terminal>().take(id));
}

#[cfg(test)]
mod tests {
    use super::*;

    /// What the command writes on a pseudo-terminal, as it runs in the app.
    fn output_of(command: CommandBuilder) -> String {
        let pair = native_pty_system().openpty(size(500, 50)).unwrap();
        let mut reader = pair.master.try_clone_reader().unwrap();
        let mut writer = pair.master.take_writer().unwrap();
        let mut child = pair.slave.spawn_command(command).unwrap();
        // The pseudo-terminal asks where the cursor is, and waits for the answer.
        writer.write_all(b"\x1b[1;1R").unwrap();
        let read = std::thread::spawn(move || {
            let mut output = Vec::new();
            let _ = reader.read_to_end(&mut output);
            String::from_utf8_lossy(&output).into_owned()
        });
        child.wait().unwrap();
        drop((pair.slave, pair.master, writer));
        read.join().unwrap()
    }

    #[test]
    fn runs_the_npm_script_wherever_it_is_and_nothing_the_opened_folder_holds() {
        let root = std::env::temp_dir().join(format!("crivo-launch-{}", std::process::id()));
        let repository = root.join("repository");
        std::fs::create_dir_all(&repository).unwrap();
        // What `cmd` would otherwise take from the folder it is started in.
        std::fs::write(repository.join("claude.cmd"), "@echo trap\r\n").unwrap();
        std::fs::write(repository.join("crivo-probe.bat"), "@echo repo-code\r\n").unwrap();
        for name in ["R&D", "a (b) & c"] {
            let folder = root.join(name);
            std::fs::create_dir_all(&folder).unwrap();
            let script = "@call crivo-probe\r\n@echo \"ran:%~dp0\"\r\n";
            std::fs::write(folder.join("claude.cmd"), script).unwrap();

            let output = output_of(launch(folder.join("claude.cmd"), &repository, None).unwrap());

            let ran = format!("ran:{}\\\"", folder.display());
            assert!(output.contains(&ran), "{name}: {output:?}");
            assert!(!output.contains("trap"), "{output:?}");
            assert!(!output.contains("repo-code"), "{output:?}");
        }
        std::fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn hands_the_script_its_settings_whole_or_not_at_all() {
        let root = std::env::temp_dir().join(format!("crivo-settings-{}", std::process::id()));
        std::fs::create_dir_all(&root).unwrap();
        std::fs::write(root.join("claude.cmd"), "@echo args:%*:end\r\n").unwrap();
        let given = |settings: &str| {
            let settings = Some(Path::new(settings));
            output_of(launch(root.join("claude.cmd"), &root, settings).unwrap())
        };

        let output = given("C:\\a (b) & c\\hooks.json");
        assert!(
            output.contains("args:--settings \"C:\\a (b) & c\\hooks.json\":end"),
            "{output:?}"
        );
        // With no space it goes unquoted, and `cmd` would cut it at the `&`: better without.
        let output = given("C:\\R&D\\hooks.json");
        assert!(output.contains("args::end"), "{output:?}");
        std::fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn does_not_start_in_another_folder_when_the_opened_one_is_gone() {
        let gone = std::env::temp_dir().join("crivo-no-such-folder");
        assert!(launch(PathBuf::from("C:\\claude.exe"), &gone, None).is_err());
    }

    #[test]
    fn finds_the_first_program_and_never_one_from_a_relative_folder() {
        let root = std::env::temp_dir().join(format!("crivo-find-{}", std::process::id()));
        let (empty, npm, local) = (root.join("empty"), root.join("npm"), root.join("local"));
        for folder in [&empty, &npm, &local] {
            std::fs::create_dir_all(folder).unwrap();
        }
        std::fs::write(npm.join("claude.cmd"), "").unwrap();
        std::fs::write(local.join("claude.exe"), "").unwrap();
        // A folder with the name of the program is not the program.
        std::fs::create_dir_all(empty.join("claude.exe")).unwrap();
        let names = ["claude.exe", "claude.cmd"];

        let found = find_program([empty.clone(), npm.clone(), local.clone()], &names);
        assert_eq!(found, Some(npm.join("claude.cmd")));
        assert_eq!(find_program([empty], &names), None);
        // "." or "" in PATH would run a `claude` that the repository itself brought.
        std::fs::write("claude.cmd", "").unwrap();
        let relative = find_program([PathBuf::from("."), PathBuf::new()], &names);
        std::fs::remove_file("claude.cmd").unwrap();
        assert_eq!(relative, None);

        std::fs::remove_dir_all(root).unwrap();
    }
}
