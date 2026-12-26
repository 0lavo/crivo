//! The pseudo-terminal where `claude` runs. One session at a time; every process it starts dies
//! with it, and with Crivo, however Crivo ends.

use std::io::{Read, Write};
use std::path::PathBuf;
use std::sync::Mutex;
use std::sync::atomic::{AtomicU32, Ordering};
use std::sync::mpsc::{Sender, channel};

use portable_pty::{CommandBuilder, MasterPty, PtySize, native_pty_system};
use tauri::ipc::{Channel, InvokeResponseBody};
use tauri::{AppHandle, Manager, State};

/// What Tauri keeps between calls: the running session, if any.
#[derive(Default)]
pub struct Terminal(Mutex<Option<Session>>);

struct Session {
    id: u32,
    // A Windows job object: closing its handle kills every process in it, children included.
    // First, as fields are dropped in this order: the processes end before their terminal closes.
    _job: win32job::Job,
    // What is typed goes to a thread that writes it: a write blocks while `claude` does not read.
    input: Sender<String>,
    master: Box<dyn MasterPty + Send>,
}

impl Terminal {
    /// Ends the session, if there is one, without waiting for it.
    pub fn end(&self) {
        let session = self.0.lock().unwrap().take();
        std::thread::spawn(move || drop(session));
    }

    /// The session, if it is still the one with this `id`.
    fn take(&self, id: u32) -> Option<Session> {
        self.0.lock().unwrap().take_if(|session| session.id == id)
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
fn claude() -> Option<CommandBuilder> {
    let path = std::env::var_os("PATH").unwrap_or_default();
    let home = std::env::var_os("USERPROFILE").map(|home| PathBuf::from(home).join(".local/bin"));
    let folders = std::env::split_paths(&path).chain(home);
    find_program(folders, &["claude.exe", "claude.cmd"]).map(launch)
}

/// How to run what was found.
fn launch(program: PathBuf) -> CommandBuilder {
    if program
        .extension()
        .is_some_and(|extension| extension == "exe")
    {
        return CommandBuilder::new(program);
    }
    // npm installs a script, which only the command interpreter can run.
    let mut command = CommandBuilder::new(std::env::var_os("ComSpec").unwrap_or("cmd.exe".into()));
    command.arg("/c");
    // With `call` first, `cmd` keeps the quotes around the path, whatever it holds.
    command.arg("call");
    command.arg(program);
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
) -> Result<u32, String> {
    static NEXT: AtomicU32 = AtomicU32::new(1);
    let mut command =
        claude().ok_or("Claude Code is not installed: the claude command was not found.")?;
    command.cwd(folder);
    command.env("COLORTERM", "truecolor");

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

    let id = NEXT.fetch_add(1, Ordering::Relaxed);
    let session = Session {
        id,
        _job: job,
        input,
        master: pair.master,
    };
    // The one before, if any, is dropped here, outside the lock: it dies now.
    let previous = app.state::<Terminal>().0.lock().unwrap().replace(session);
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
) -> Result<u32, String> {
    tauri::async_runtime::spawn_blocking(move || start(app, folder, (cols, rows), output, ended))
        .await
        .map_err(|error| error.to_string())?
}

#[tauri::command]
pub fn terminal_write(terminal: State<Terminal>, id: u32, data: String) {
    if let Some(session) = terminal
        .0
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
        .0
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

    #[test]
    fn runs_a_script_from_a_folder_the_command_interpreter_would_split() {
        let root = std::env::temp_dir().join(format!("crivo-launch-{}", std::process::id()));
        let folder = root.join("a (b) & c");
        std::fs::create_dir_all(&folder).unwrap();
        std::fs::write(folder.join("claude.cmd"), "@echo ran\r\n").unwrap();

        let command = launch(folder.join("claude.cmd"));
        let argv = command.get_argv();
        let output = std::process::Command::new(&argv[0])
            .args(&argv[1..])
            .output()
            .unwrap();
        assert_eq!(String::from_utf8_lossy(&output.stdout).trim(), "ran");

        std::fs::remove_dir_all(root).unwrap();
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
