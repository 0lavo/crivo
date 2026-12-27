//! The pseudo-terminals: Claude Code's, and those "New" opens. Every process started in one dies
//! with it, and with Crivo, however Crivo ends.

use std::collections::HashMap;
use std::ffi::{OsStr, OsString};
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::sync::atomic::{AtomicU32, Ordering};
use std::sync::mpsc::{Sender, channel};

use portable_pty::{CommandBuilder, MasterPty, PtySize, native_pty_system};
use sysinfo::{Pid, ProcessRefreshKind, ProcessesToUpdate, System, UpdateKind};
use tauri::ipc::{Channel, InvokeResponseBody};
use tauri::{AppHandle, Manager, State};

use crate::hooks::{Event, Hooks, PLAN_RULE};

/// What Tauri keeps between calls: the running sessions, by their number.
#[derive(Default)]
pub struct Terminal {
    sessions: Mutex<HashMap<u32, Session>>,
    hooks: Hooks,
}

/// What can run in a terminal. The interface only names one; here it becomes a program.
#[derive(Clone, Copy, Debug, PartialEq, serde::Deserialize, serde::Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Program {
    /// Claude Code itself, the only one whose hooks feed the sidebar.
    Main,
    /// Another Claude Code, on its own.
    Claude,
    Codex,
    /// PowerShell.
    Shell,
}

/// Makes PowerShell say when it is back at its prompt, with a sequence that shows nothing: what
/// tells an idle shell from one running a command of its own, such as `Start-Sleep`.
const MARK_PROMPT: &str = "$global:CrivoPrompt = $function:prompt; \
    function global:prompt { [char]27 + ']7771;p' + [char]7 + (& $global:CrivoPrompt) }";

impl Program {
    fn title(self) -> &'static str {
        match self {
            Program::Main | Program::Claude => "Claude Code",
            Program::Codex => "Codex",
            Program::Shell => "PowerShell",
        }
    }

    /// Where it is: on `path`, or for `claude` also where its installer puts it. Never in the
    /// project's folder.
    fn find(self, path: &OsStr, home: Option<&Path>) -> Option<PathBuf> {
        let folders = || std::env::split_paths(path);
        match self {
            Program::Main | Program::Claude => {
                let installed = home.map(|home| home.join(".local/bin"));
                find_program(folders().chain(installed), &["claude.exe", "claude.cmd"])
            }
            Program::Codex => find_program(folders(), &["codex.exe", "codex.cmd"]),
            Program::Shell => find_program(folders(), &["pwsh.exe"])
                .or_else(|| find_program(folders(), &["powershell.exe"])),
        }
    }

    /// The same, on this computer.
    fn find_here(self) -> Option<PathBuf> {
        let path = std::env::var_os("PATH").unwrap_or_default();
        let home = std::env::var_os("USERPROFILE").map(PathBuf::from);
        self.find(&path, home.as_deref())
    }
}

/// A file handed to `claude`, there as long as its session.
struct Handed(PathBuf);

impl Drop for Handed {
    fn drop(&mut self) {
        let _ = std::fs::remove_file(&self.0);
    }
}

impl Handed {
    /// In Crivo's own folder: nothing is written to the user's settings or the repository's.
    fn write(app: &AppHandle, name: &str, content: &str) -> Option<Self> {
        let folder = app.path().app_local_data_dir().ok()?;
        std::fs::create_dir_all(&folder).ok()?;
        let path = folder.join(name);
        std::fs::write(&path, content).ok()?;
        Some(Handed(path))
    }
}

struct Session {
    // A Windows job object: closing its handle kills every process in it, children included.
    // `None` once it was closed.
    job: Option<win32job::Job>,
    // What is typed goes to a thread that writes it: a write blocks while the program does not read.
    input: Sender<String>,
    master: Box<dyn MasterPty + Send>,
    /// The settings of its hooks, and the rule of the review file.
    _handed: [Option<Handed>; 2],
    pid: Option<u32>,
    /// What every program started in this terminal carries (see `MARK`).
    mark: String,
}

impl Drop for Session {
    // Before the fields: the processes end before their terminal closes.
    fn drop(&mut self) {
        end_programs(self.pid, &self.mark, self.job.take());
    }
}

impl Terminal {
    /// Crivo is leaving: what it holds is not dropped then, and the settings file would stay.
    /// What broke away from a job would outlive Crivo, so it is ended here.
    pub fn quit(&self) {
        for session in self.sessions.lock().unwrap().values_mut() {
            session._handed = [None, None];
            end_programs(session.pid, &session.mark, session.job.take());
        }
    }

    /// Ends every session, without waiting for them.
    pub fn end(&self) {
        let sessions = std::mem::take(&mut *self.sessions.lock().unwrap());
        std::thread::spawn(move || drop(sessions));
    }

    /// The session with this `id`, if it is still there.
    fn take(&self, id: u32) -> Option<Session> {
        self.sessions.lock().unwrap().remove(&id)
    }
}

/// A job that kills what is in it once it is dropped.
fn job() -> Result<win32job::Job, win32job::JobError> {
    let mut limits = win32job::ExtendedLimitInfo::new();
    limits.limit_kill_on_job_close();
    win32job::Job::create_with_limit_info(&limits)
}

#[link(name = "kernel32")]
unsafe extern "system" {
    fn SetConsoleCtrlHandler(handler: *const std::ffi::c_void, add: i32) -> i32;
}

/// Whoever starts Crivo may have told it to ignore Ctrl+C, and what it starts would inherit that:
/// nothing in its terminals could then be interrupted. Called once, before any of them.
pub fn let_ctrl_c_through() {
    // SAFETY: with no handler and `FALSE` the function only clears that flag of this process.
    unsafe { SetConsoleCtrlHandler(std::ptr::null(), 0) };
}

/// A variable each terminal gives its program, and that what it starts inherits. It finds what
/// neither the job nor the tree holds: the Store's PowerShell leaves what it starts out of its
/// job, and a process whose parent has ended is in no tree.
const MARK: &str = "CRIVO_TERMINAL";

/// Every process on this computer, with which one started it and its environment.
fn processes() -> Option<System> {
    let mut system = System::new().ok()?;
    let only = ProcessRefreshKind::nothing().with_environ(UpdateKind::Always);
    system.refresh_processes_specifics(ProcessesToUpdate::All, true, only);
    Some(system)
}

/// What `root` started, and what that started.
fn descendants(system: &System, root: Pid) -> Vec<Pid> {
    let mut found = vec![root];
    let mut next = 0;
    while let Some(parent) = found.get(next).and_then(|pid| system.process(*pid)) {
        // Windows reuses numbers: one older than its "parent" was started by an earlier owner.
        let children: Vec<Pid> = system
            .processes()
            .iter()
            .filter(|(pid, child)| {
                child.parent() == Some(parent.pid())
                    && child.start_time() >= parent.start_time()
                    && !found.contains(pid)
            })
            .map(|(pid, _)| *pid)
            .collect();
        found.extend(children);
        next += 1;
    }
    found.split_off(1)
}

/// What still runs of a terminal, its own program left out: what descends from it, and what
/// carries its mark.
// shortcut: one started with a new environment, whose parent has ended, is not found.
fn programs(system: &System, shell: Option<u32>, mark: &str) -> Vec<Pid> {
    let shell = shell.map(Pid::from_u32);
    let mut found = shell.map_or_else(Vec::new, |shell| descendants(system, shell));
    let carried = OsString::from(format!("{MARK}={mark}"));
    let marked: Vec<Pid> = system
        .processes()
        .iter()
        .filter(|(pid, process)| process.environ().contains(&carried) && !found.contains(pid))
        .map(|(pid, _)| *pid)
        .collect();
    found.extend(marked);
    found.retain(|pid| Some(*pid) != shell);
    found
}

/// Whether the shell has programs of its own running. In doubt, it has.
fn has_programs(shell: Option<u32>, mark: &str) -> bool {
    processes().is_none_or(|system| !programs(&system, shell, mark).is_empty())
}

/// How many times what is left of a terminal is looked for, once its shell is gone.
const PASSES: usize = 5;

/// Ends what a terminal started. `job` holds its shell, and is closed first: a shell that still
/// runs could start more after the processes were read.
fn end_programs(shell: Option<u32>, mark: &str, job: Option<win32job::Job>) {
    // The tree can only be followed while the shell is there: read before, end after. Windows
    // reuses numbers, so each is kept with the time it started.
    let tree: Vec<(Pid, u64)> = processes().map_or_else(Vec::new, |system| {
        let found = programs(&system, shell, mark).into_iter();
        found
            .filter_map(|pid| Some((pid, system.process(pid)?.start_time())))
            .collect()
    });
    drop(job);
    for _ in 0..PASSES {
        let Some(system) = processes() else { return };
        let marked = programs(&system, None, mark);
        let left: Vec<_> = system
            .processes()
            .iter()
            .filter(|(pid, process)| {
                marked.contains(pid) || tree.contains(&(**pid, process.start_time()))
            })
            .collect();
        if left.is_empty() {
            return;
        }
        for (_, process) in left {
            process.kill();
        }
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

/// How to run what was found, in `folder`.
fn launch(
    program: PathBuf,
    kind: Program,
    folder: &Path,
    settings: Option<&Path>,
    rule: Option<&Path>,
    mark: &str,
) -> Result<CommandBuilder, String> {
    // The pseudo-terminal would start in the home folder instead, without a word.
    if !folder.is_dir() {
        let gone = folder.display();
        let title = kind.title();
        return Err(format!(
            "{title} did not start: {gone} is not a folder any more."
        ));
    }
    let is_script = program
        .extension()
        .is_none_or(|extension| extension != "exe");
    // What `cmd` cuts a script's arguments at, when no space puts them in quotes. The path holds
    // the user's name; without the settings, the sidebar only shows Claude Code, and without
    // the rule it is told of the review file at the end of a request.
    let cut = |path: &Path| {
        let path = path.to_string_lossy();
        !path.contains(' ') && path.contains(['&', '^'])
    };
    let handed = [
        ("--settings", settings),
        // Added to the system prompt: the user's CLAUDE.md stays as it is.
        ("--append-system-prompt-file", rule),
    ];
    let mut command = if is_script {
        script(&program)
    } else {
        CommandBuilder::new(program)
    };
    for (flag, file) in handed {
        if let Some(file) = file.filter(|path| !is_script || !cut(path)) {
            command.arg(flag);
            command.arg(file);
        }
    }
    if kind == Program::Shell {
        command.args(["-NoLogo", "-NoExit", "-Command", MARK_PROMPT]);
    }
    command.cwd(folder);
    command.env("COLORTERM", "truecolor");
    command.env(MARK, mark);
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

/// Claude Code takes clicks only in its fullscreen renderer, which it gives up on a computer where
/// a session ended in its first seconds, as one closed with its project does. Asked for this way,
/// no session counts as such. Unless the person chose another renderer.
fn keep_fullscreen(command: &mut CommandBuilder, kind: Program, user_settings: &str) {
    const ASK: &str = "CLAUDE_CODE_NO_FLICKER";
    if !matches!(kind, Program::Main | Program::Claude) || command.get_env(ASK).is_some() {
        return;
    }
    let settings: serde_json::Value =
        serde_json::from_str(user_settings.trim_start_matches('\u{feff}')).unwrap_or_default();
    if settings["tui"]
        .as_str()
        .is_none_or(|tui| tui == "fullscreen")
    {
        command.env(ASK, "1");
    }
}

/// The person's own settings of Claude Code, or nothing.
fn user_settings() -> String {
    let folder = std::env::var_os("CLAUDE_CONFIG_DIR")
        .map(PathBuf::from)
        .or_else(|| Some(PathBuf::from(std::env::var_os("USERPROFILE")?).join(".claude")));
    folder
        .and_then(|folder| std::fs::read_to_string(folder.join("settings.json")).ok())
        .unwrap_or_default()
}

fn size(cols: u16, rows: u16) -> PtySize {
    PtySize {
        cols: cols.max(1),
        rows: rows.max(1),
        pixel_width: 0,
        pixel_height: 0,
    }
}

/// A session that was opened, with what is left to follow it: its program and what it writes.
type Opened = (
    Session,
    Box<dyn portable_pty::Child + Send + Sync>,
    Box<dyn Read + Send>,
);

/// Starts `command` in a pseudo-terminal of its own, held by the job `assign` puts it in: all of a
/// session but what the interface is told. The tests start theirs here too.
fn open(
    command: CommandBuilder,
    (cols, rows): (u16, u16),
    mark: String,
    handed: [Option<Handed>; 2],
    assign: impl FnOnce(&win32job::Job, isize) -> Result<(), String>,
) -> Result<Opened, String> {
    let text = |error: &dyn std::fmt::Display| error.to_string();
    let pair = native_pty_system()
        .openpty(size(cols, rows))
        .map_err(|error| text(&error))?;
    let job = job().map_err(|error| text(&error))?;
    let mut child = pair
        .slave
        .spawn_command(command)
        .map_err(|error| text(&error))?;
    let assigned = match child.as_raw_handle() {
        Some(handle) => assign(&job, handle as isize),
        None => Ok(()),
    };
    if let Err(error) = assigned {
        // Without the job it could be left running after Crivo.
        let _ = child.kill();
        return Err(error);
    }
    let reader = pair
        .master
        .try_clone_reader()
        .map_err(|error| text(&error))?;
    let mut writer = pair.master.take_writer().map_err(|error| text(&error))?;
    let (input, typed) = channel::<String>();
    // Ends when the session is dropped and its sender with it.
    std::thread::spawn(move || {
        for data in typed {
            if writer.write_all(data.as_bytes()).is_err() || writer.flush().is_err() {
                break;
            }
        }
    });
    let session = Session {
        pid: child.process_id(),
        mark,
        job: Some(job),
        input,
        master: pair.master,
        _handed: handed,
    };
    Ok((session, child, reader))
}

#[allow(clippy::too_many_arguments)]
fn start(
    app: AppHandle,
    kind: Program,
    folder: String,
    (cols, rows): (u16, u16),
    output: Channel<InvokeResponseBody>,
    ended: Channel<()>,
    events: Channel<Event>,
    auto_plan: bool,
) -> Result<u32, String> {
    static NEXT: AtomicU32 = AtomicU32::new(1);
    let title = kind.title();
    let program = kind.find_here().ok_or_else(|| match kind {
        Program::Main => "Claude Code is not installed: the claude command was not found.".into(),
        _ => format!("{title} did not start: it was not found on this computer."),
    })?;
    let id = NEXT.fetch_add(1, Ordering::Relaxed);
    // Only Claude Code itself reports to the sidebar and gets the rule: the others just run.
    let main = kind == Program::Main;
    let process = std::process::id();
    let settings = main
        .then(|| app.state::<Terminal>().hooks.settings(events, auto_plan))
        .flatten()
        .and_then(|json| Handed::write(&app, &format!("hooks-{process}-{id}.json"), &json));
    let rule = (main && auto_plan)
        .then(|| Handed::write(&app, &format!("plan-rule-{process}-{id}.md"), PLAN_RULE))
        .flatten();
    let path = |file: &Option<Handed>| file.as_ref().map(|file| file.0.clone());
    let (hooks_file, rule_file) = (path(&settings), path(&rule));
    let mark = format!("{}-{id}", std::process::id());
    let mut command = launch(
        program,
        kind,
        Path::new(&folder),
        hooks_file.as_deref(),
        rule_file.as_deref(),
        &mark,
    )?;
    keep_fullscreen(&mut command, kind, &user_settings());

    let assign = |job: &win32job::Job, handle| {
        job.assign_process(handle)
            .map_err(|error| error.to_string())
    };
    let (session, mut child, mut reader) =
        open(command, (cols, rows), mark, [settings, rule], assign)
            .map_err(|error| format!("{title} did not start: {error}"))?;
    app.state::<Terminal>()
        .sessions
        .lock()
        .unwrap()
        .insert(id, session);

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

/// Starts a program in `folder`, in a terminal of its own. `ended` is told when it exits.
#[tauri::command]
#[allow(clippy::too_many_arguments)]
pub async fn terminal_start(
    app: AppHandle,
    program: Program,
    folder: String,
    cols: u16,
    rows: u16,
    output: Channel<InvokeResponseBody>,
    ended: Channel<()>,
    events: Channel<Event>,
    auto_plan: bool,
) -> Result<u32, String> {
    let size = (cols, rows);
    tauri::async_runtime::spawn_blocking(move || {
        start(app, program, folder, size, output, ended, events, auto_plan)
    })
    .await
    .map_err(|error| error.to_string())?
}

/// The interface's answer to a hook Claude Code is waiting on (see `Hooks::reply`).
#[tauri::command]
pub fn hook_reply(terminal: State<Terminal>, ask: u32, problem: Option<String>) {
    terminal.hooks.reply(ask, problem);
}

#[tauri::command]
pub fn terminal_write(terminal: State<Terminal>, id: u32, data: String) {
    if let Some(session) = terminal.sessions.lock().unwrap().get(&id) {
        let _ = session.input.send(data);
    }
}

#[tauri::command]
pub fn terminal_resize(terminal: State<Terminal>, id: u32, cols: u16, rows: u16) {
    if let Some(session) = terminal.sessions.lock().unwrap().get(&id) {
        let _ = session.master.resize(size(cols, rows));
    }
}

/// Whether a shell has programs of its own running; `false` once it is gone.
/// `async`: reading what runs on the computer takes a moment.
#[tauri::command]
pub async fn terminal_busy(app: AppHandle, id: u32) -> bool {
    let terminal = app.state::<Terminal>();
    let found = terminal.sessions.lock().unwrap().get(&id).map(|session| {
        // The job also holds one whose parent ended, started with a new environment.
        let in_job = session.job.as_ref().map(|job| job.query_process_id_list());
        let held = matches!(in_job, Some(Ok(ids)) if ids.len() > 1);
        (held, session.pid, session.mark.clone())
    });
    // The list of sessions is let go by now: typing goes on while the processes are read.
    found.is_some_and(|(held, pid, mark)| held || has_programs(pid, &mark))
}

/// The agents "New" can start: those found on this computer.
#[tauri::command]
pub async fn installed_agents() -> Vec<Program> {
    // Off the interface thread: a folder of the PATH may be on a slow drive.
    tauri::async_runtime::spawn_blocking(|| {
        let agents = [Program::Claude, Program::Codex].into_iter();
        agents.filter(|agent| agent.find_here().is_some()).collect()
    })
    .await
    .unwrap_or_default()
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
        typing_into(command, "")
    }

    /// The same, with `typed` waiting for it.
    fn typing_into(command: CommandBuilder, typed: &str) -> String {
        let pair = native_pty_system().openpty(size(500, 50)).unwrap();
        let mut reader = pair.master.try_clone_reader().unwrap();
        let mut writer = pair.master.take_writer().unwrap();
        let mut child = pair.slave.spawn_command(command).unwrap();
        // The pseudo-terminal asks where the cursor is, and waits for the answer.
        writer.write_all(b"\x1b[1;1R").unwrap();
        writer.write_all(typed.as_bytes()).unwrap();
        let read = std::thread::spawn(move || {
            let mut output = Vec::new();
            let _ = reader.read_to_end(&mut output);
            String::from_utf8_lossy(&output).into_owned()
        });
        let ended = ended_within(child.as_mut(), 30);
        drop((pair.slave, pair.master, writer));
        let output = read.join().unwrap();
        assert!(ended, "still running after 30 s: {output:?}");
        output
    }

    /// Waits for a test's program to end, for `seconds`; ends it if it is still there then.
    fn ended_within(child: &mut dyn portable_pty::Child, seconds: u64) -> bool {
        let started = std::time::Instant::now();
        while matches!(child.try_wait(), Ok(None)) {
            if started.elapsed().as_secs() >= seconds {
                let _ = child.kill();
                return false;
            }
            std::thread::sleep(std::time::Duration::from_millis(50));
        }
        true
    }

    /// The `ping`s sent to `address`, a test's own; ended too, with `end`.
    fn pings(address: &str, end: bool) -> Vec<Pid> {
        running("ping.exe", address, end)
    }

    /// The processes called `name` with `argument`; ended too, with `end`.
    fn running(name: &str, argument: &str, end: bool) -> Vec<Pid> {
        let mut system = System::new().unwrap();
        let with_commands = ProcessRefreshKind::nothing().with_cmd(UpdateKind::Always);
        system.refresh_processes_specifics(ProcessesToUpdate::All, true, with_commands);
        let mine = system.processes().values().filter(|process| {
            process.name().eq_ignore_ascii_case(name)
                && process.cmd().iter().any(|part| *part == *argument)
        });
        mine.map(|process| {
            if end {
                process.kill();
            }
            process.pid()
        })
        .collect()
    }

    /// A real PowerShell in a session, opened as `start` opens it, with `typed` waiting for it.
    fn shell_session(
        mark: &str,
        typed: &str,
    ) -> (Session, Box<dyn portable_pty::Child + Send + Sync>) {
        let_ctrl_c_through();
        let shell = Program::Shell.find_here().expect("PowerShell");
        let folder = std::env::temp_dir();
        let command = launch(shell, Program::Shell, &folder, None, None, mark).unwrap();
        let assign = |job: &win32job::Job, handle| {
            job.assign_process(handle)
                .map_err(|error| error.to_string())
        };
        let (session, child, mut reader) =
            open(command, (120, 40), mark.to_string(), [None, None], assign).unwrap();
        std::thread::spawn(move || {
            let mut buffer = [0u8; 4096];
            while matches!(reader.read(&mut buffer), Ok(read) if read > 0) {}
        });
        // The pseudo-terminal asks where the cursor is, and waits for the answer.
        session.input.send(format!("\x1b[1;1R{typed}")).unwrap();
        (session, child)
    }

    #[test]
    fn a_program_that_cannot_be_put_in_its_job_is_ended() {
        // With no console of its own, closing the pseudo-terminal leaves it running: only being
        // ended does. It goes by itself after 10 s.
        let script = std::env::temp_dir().join(format!("crivo-unheld-{}.vbs", std::process::id()));
        std::fs::write(&script, "WScript.Sleep 10000").unwrap();
        let argument = script.to_string_lossy().into_owned();
        let mut command = CommandBuilder::new("wscript.exe");
        command.args(["//B", "//Nologo", &argument]);
        let refused = |_: &win32job::Job, _| Err("no job".to_string());

        let started = open(command, (120, 40), "unheld".into(), [None, None], refused);
        // Ending a process takes a moment to show.
        std::thread::sleep(std::time::Duration::from_millis(500));

        let left = running("wscript.exe", &argument, true);
        std::fs::remove_file(&script).unwrap();
        assert_eq!(started.err(), Some("no job".to_string()));
        assert_eq!(left, Vec::<Pid>::new(), "left running");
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

            let output = output_of(
                launch(
                    folder.join("claude.cmd"),
                    Program::Main,
                    &repository,
                    None,
                    None,
                    "test",
                )
                .unwrap(),
            );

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
            let claude = root.join("claude.cmd");
            output_of(launch(claude, Program::Main, &root, settings, None, "test").unwrap())
        };

        let output = given("C:\\a (b) & c\\hooks.json");
        assert!(
            output.contains("args:--settings \"C:\\a (b) & c\\hooks.json\":end"),
            "{output:?}"
        );
        // With no space it goes unquoted, and `cmd` would cut it at the `&`: better without.
        let output = given("C:\\R&D\\hooks.json");
        assert!(output.contains("args::end"), "{output:?}");
        // With the automatic plan, the rule too: added to the system prompt, not in its place.
        let claude = root.join("claude.cmd");
        let settings = Some(Path::new("C:\\a b\\hooks.json"));
        let rule = Some(Path::new("C:\\a b\\rule.md"));
        let output =
            output_of(launch(claude, Program::Main, &root, settings, rule, "test").unwrap());
        let args = "args:--settings \"C:\\a b\\hooks.json\" --append-system-prompt-file \"C:\\a b\\rule.md\":end";
        assert!(output.contains(args), "{output:?}");
        std::fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn claude_code_is_asked_for_the_renderer_that_takes_clicks() {
        let asked = |kind: Program, settings: &str| {
            let mut command = CommandBuilder::new("claude.exe");
            // Whatever the tests were started with.
            command.env_remove("CLAUDE_CODE_NO_FLICKER");
            keep_fullscreen(&mut command, kind, settings);
            command
                .get_env("CLAUDE_CODE_NO_FLICKER")
                .map(OsStr::to_owned)
        };
        let yes = Some(OsString::from("1"));

        assert_eq!(asked(Program::Main, ""), yes);
        assert_eq!(asked(Program::Claude, r#"{"tui": "fullscreen"}"#), yes);
        // What the person chose stays.
        assert_eq!(asked(Program::Main, r#"{"tui": "default"}"#), None);
        // Saved with a byte order mark, as Notepad and PowerShell 5 can.
        assert_eq!(asked(Program::Main, "\u{feff}{\"tui\": \"default\"}"), None);
        // Nobody else is Claude Code.
        assert_eq!(asked(Program::Shell, ""), None);
        assert_eq!(asked(Program::Codex, ""), None);
    }

    #[test]
    fn does_not_start_in_another_folder_when_the_opened_one_is_gone() {
        let gone = std::env::temp_dir().join("crivo-no-such-folder");
        let claude = PathBuf::from("C:\\claude.exe");
        assert!(launch(claude, Program::Main, &gone, None, None, "test").is_err());
    }

    #[test]
    fn looks_for_each_program_on_the_path_under_its_own_names() {
        let root = std::env::temp_dir().join(format!("crivo-programs-{}", std::process::id()));
        let (first, second) = (root.join("first"), root.join("second"));
        std::fs::create_dir_all(&first).unwrap();
        std::fs::create_dir_all(second.join(".local/bin")).unwrap();
        std::fs::write(first.join("powershell.exe"), "").unwrap();
        std::fs::write(second.join("pwsh.exe"), "").unwrap();
        std::fs::write(second.join("codex.cmd"), "").unwrap();
        std::fs::write(second.join(".local/bin/claude.exe"), "").unwrap();
        let path = std::env::join_paths([&first, &second]).unwrap();
        let find = |program: Program| program.find(&path, Some(&second));

        // PowerShell 7 wherever it is, before the one that comes with Windows.
        assert_eq!(find(Program::Shell), Some(second.join("pwsh.exe")));
        assert_eq!(find(Program::Codex), Some(second.join("codex.cmd")));
        // Only `claude` is also looked for where its installer puts it.
        assert_eq!(
            find(Program::Claude),
            Some(second.join(".local/bin/claude.exe"))
        );
        assert_eq!(find(Program::Main), find(Program::Claude));
        std::fs::remove_file(second.join("pwsh.exe")).unwrap();
        assert_eq!(find(Program::Shell), Some(first.join("powershell.exe")));
        std::fs::remove_file(second.join("codex.cmd")).unwrap();
        assert_eq!(find(Program::Codex), None);
        std::fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn what_a_shell_starts_is_seen_and_ended_with_no_job_to_hold_it() {
        // No job: what a PowerShell from the Store starts does not stay in one.
        let mut shell = std::process::Command::new("cmd.exe")
            .arg("/k")
            .stdin(std::process::Stdio::piped())
            .stdout(std::process::Stdio::null())
            .spawn()
            .unwrap();
        // A mark nothing carries: only the tree tells here.
        let busy = || has_programs(Some(shell.id()), "none");
        let soon = |wanted: &dyn Fn() -> bool| {
            let started = std::time::Instant::now();
            while !wanted() && started.elapsed().as_secs() < 10 {
                std::thread::sleep(std::time::Duration::from_millis(50));
            }
            wanted()
        };
        let idle = !busy();
        let shell_id = Pid::from_u32(shell.id());

        // A child and a grandchild.
        let typed = shell.stdin.as_mut().unwrap();
        typed.write_all(b"cmd /c ping -n 10 127.0.0.1\r\n").unwrap();
        let started = soon(&|| descendants(&processes().unwrap(), shell_id).len() == 2);
        let seen = has_programs(Some(shell.id()), "none");

        let left = descendants(&processes().unwrap(), shell_id);
        end_programs(Some(shell.id()), "none", None);
        let ended = soon(&|| {
            let now = processes().unwrap();
            left.iter().all(|pid| now.process(*pid).is_none())
        });
        // Closed before anything is asserted: a failure leaves nothing running.
        shell.kill().unwrap();
        shell.wait().unwrap();
        assert!(idle, "busy with nothing started");
        assert!(started && seen, "started: {started}, seen: {seen}");
        assert!(ended, "left running");
    }

    #[test]
    fn nothing_a_shell_started_outlives_its_session() {
        // An address of its own, to tell these two pings from any other.
        let address = format!("127.9.{}.1", std::process::id() % 250);
        // One with a console of its own, one whose parent ends at once; then the shell leaves.
        let typed = format!(
            "Start-Process -WindowStyle Hidden ping -ArgumentList '-n','10','{address}'; \
             Start-Process -WindowStyle Hidden cmd -ArgumentList '/c','start /b ping -n 10 {address}'; \
             Start-Sleep 2; exit\r"
        );
        // The real PowerShell: what the Store's starts does not stay in a job.
        let (session, mut child) = shell_session(&format!("test-{}", std::process::id()), &typed);
        let exited = ended_within(child.as_mut(), 30);
        drop(session);

        let left = pings(&address, true);
        assert!(exited, "the shell did not exit");
        assert_eq!(left, Vec::<Pid>::new(), "left running");
    }

    #[test]
    fn closing_a_terminal_ends_what_its_shell_is_still_starting() {
        let address = format!("127.9.{}.2", std::process::id() % 250);
        // Four at most, each gone by itself after 10 s.
        let typed = format!(
            "1..4 | ForEach-Object {{ Start-Process -WindowStyle Hidden ping -ArgumentList '-n','10','{address}'; \
             Start-Sleep -Milliseconds 100 }}\r"
        );
        let (session, mut child) = shell_session(&format!("busy-{}", std::process::id()), &typed);
        let started = std::time::Instant::now();
        while pings(&address, false).is_empty() && started.elapsed().as_secs() < 20 {
            std::thread::sleep(std::time::Duration::from_millis(20));
        }
        let seen = !pings(&address, false).is_empty();
        // Closed while the shell is still at it.
        drop(session);
        let exited = ended_within(child.as_mut(), 5);
        std::thread::sleep(std::time::Duration::from_secs(1));

        let left = pings(&address, true);
        assert!(seen && exited, "seen: {seen}, shell ended: {exited}");
        assert_eq!(left, Vec::<Pid>::new(), "left running");
    }

    #[test]
    fn powershell_marks_each_prompt_through_the_pseudo_terminal() {
        let shell = Program::Shell.find_here().expect("PowerShell");
        let folder = std::env::temp_dir();
        let command = launch(shell, Program::Shell, &folder, None, None, "test").unwrap();
        let output = typing_into(command, "exit\r");
        assert!(output.contains("\x1b]7771;p\x07"), "{output:?}");
    }

    #[test]
    fn ctrl_c_interrupts_even_if_whoever_started_crivo_ignored_it() {
        // As inherited from a parent that ignores it.
        // SAFETY: only sets that flag of the test process, which the next call clears.
        unsafe { SetConsoleCtrlHandler(std::ptr::null(), 1) };
        let_ctrl_c_through();
        let shell = Program::Shell.find_here().expect("PowerShell");
        let folder = std::env::temp_dir();
        let pair = native_pty_system().openpty(size(120, 40)).unwrap();
        let mut reader = pair.master.try_clone_reader().unwrap();
        let mut writer = pair.master.take_writer().unwrap();
        let command = launch(shell, Program::Shell, &folder, None, None, "test").unwrap();
        let mut child = pair.slave.spawn_command(command).unwrap();
        writer.write_all(b"\x1b[1;1R").unwrap();
        let (sent, received) = channel::<Vec<u8>>();
        std::thread::spawn(move || {
            let mut buffer = [0u8; 4096];
            while let Ok(read) = reader.read(&mut buffer) {
                if read == 0 || sent.send(buffer[..read].to_vec()).is_err() {
                    break;
                }
            }
        });
        let mut output = Vec::new();
        let mut prompts = |wanted: usize| {
            let end = std::time::Instant::now() + std::time::Duration::from_secs(20);
            loop {
                let text = String::from_utf8_lossy(&output).into_owned();
                if text.matches("\x1b]7771;p\x07").count() >= wanted {
                    return true;
                }
                if std::time::Instant::now() > end {
                    return false;
                }
                if let Ok(part) = received.recv_timeout(std::time::Duration::from_millis(100)) {
                    output.extend(part);
                }
            }
        };
        let ready = prompts(1);
        writer.write_all(b"Start-Sleep 30\r").unwrap();
        std::thread::sleep(std::time::Duration::from_secs(1));
        writer.write_all(b"\x03").unwrap();
        let back = prompts(2);
        child.kill().unwrap();
        assert!(ready, "no first prompt");
        assert!(back, "Ctrl+C did not bring the prompt back");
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
