//! Everything Crivo asks Git.

use std::collections::{BTreeMap, HashSet};
use std::fmt;
use std::io::{BufRead, BufReader, ErrorKind, Read, Write};
use std::os::windows::process::CommandExt;
use std::path::{Path, PathBuf};
use std::process::{Command, Output, Stdio};
use std::sync::Mutex;
use std::sync::atomic::{AtomicUsize, Ordering};

/// How the question about a repository's own programs begins: the interface tells it by this.
const OWN_PROGRAMS: &str = "This repository's own Git settings run a program when it is read:";

/// The questions answered "yes", each naming its repository and programs. Until Crivo closes.
static TRUSTED: Mutex<Vec<String>> = Mutex::new(Vec::new());

/// Windows flag: do not flash a console window for each `git` call.
const CREATE_NO_WINDOW: u32 = 0x0800_0000;

/// Where the Agent writes the plan, from the root.
const PLAN: &str = ".crivo/revisao.md";

#[derive(Debug, serde::Serialize)]
pub struct Repository {
    pub root: PathBuf,
    /// Branch name, or "detached at <short hash>".
    pub branch: String,
    /// The main branch the changes are measured from, such as "origin/main".
    pub main: String,
    /// Everything that changed since the branch left the main branch.
    pub files: Vec<ChangedFile>,
    /// What the Agent wrote in `.crivo/revisao.md`, if the file is there.
    pub plan: Option<String>,
    pub plan_unreadable: bool,
    /// What `repository_state` said just before the content was read.
    pub state: State,
}

/// Two states are only ever compared: equal means there is nothing new.
#[derive(Debug, Default, PartialEq, serde::Serialize)]
pub struct State {
    pub tracked: String,
    /// The files Git does not track, apart, so that the ignored ones can be left out.
    pub untracked: Vec<Untracked>,
}

#[derive(Debug, PartialEq, serde::Serialize)]
pub struct Untracked {
    pub path: String,
    /// Its size and date.
    pub stamp: String,
    /// The folders it can be ignored with.
    pub folders: Vec<String>,
}

#[derive(Debug, serde::Serialize)]
pub struct ChangedFile {
    /// Relative to the root, with `/`.
    pub path: String,
    pub status: Status,
    /// Where a renamed file was before.
    pub old_path: Option<String>,
    /// `None` for a binary file, whose content is never loaded, and for an unreadable one.
    pub diff: Option<FileDiff>,
    /// Another program holds the file, or there is no permission to read it.
    pub unreadable: bool,
    /// Git does not follow it yet: only these can be ignored in Crivo.
    pub untracked: bool,
    /// Of an untracked file: the folders it can be ignored with, as "a/" and "a/b/".
    pub folders: Vec<String>,
    /// Changes whenever the content does: what a "reviewed" mark is kept against.
    pub version: String,
}

#[derive(Debug, PartialEq, serde::Serialize)]
pub struct FileDiff {
    /// The file at the merge-base. Empty for a new file.
    pub old: String,
    /// Git's hunks, from the first `@@`.
    pub patch: String,
}

#[derive(Debug, Clone, Copy, PartialEq, serde::Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Status {
    New,
    Changed,
    Deleted,
    Renamed,
}

#[derive(Debug)]
pub enum OpenError {
    GitNotInstalled,
    NotARepository,
    NoMainBranch,
    NoWorkTree,
    NoCommits,
    NoCommonHistory,
    /// A partial clone without the old version of a changed file, and the main branch's name.
    NotDownloaded(String),
    /// Not read yet: the question to ask first (see `ask_about_filters`).
    OwnPrograms(String),
    /// Any other failure, with Git's own message.
    Git(String),
}

impl fmt::Display for OpenError {
    fn fmt(&self, f: &mut fmt::Formatter) -> fmt::Result {
        match self {
            Self::GitNotInstalled => f.write_str("Git is not installed or is not in the PATH."),
            Self::NotARepository => f.write_str("This folder is not a Git repository."),
            Self::NoMainBranch => {
                f.write_str("This repository has no main branch: no origin/HEAD, main or master.")
            }
            Self::NoCommits => f.write_str("This repository has no commits yet."),
            Self::NoCommonHistory => {
                f.write_str("This branch has no history in common with the main branch.")
            }
            Self::NoWorkTree => f.write_str(
                "This folder has no working files: it is a .git folder or a bare repository. \
                 Open the project folder instead.",
            ),
            Self::NotDownloaded(main) => write!(
                f,
                "This is a partial clone, and old versions of some changed files are not on this \
                 computer. Crivo downloads nothing. Run \"git diff --stat {main}...\" in a \
                 terminal, then open it again."
            ),
            Self::OwnPrograms(asked) => f.write_str(asked),
            Self::Git(message) => write!(f, "Git failed: {message}"),
        }
    }
}

/// `git -C folder args`, ready to run.
fn command(folder: &Path, args: &[&str]) -> Command {
    let mut command = Command::new("git");
    command
        // Reading must never lock the index the agent is writing to.
        .arg("--no-optional-locks")
        // All three can name a program in the repository's own settings, which a copied folder
        // brings: reading would run it. The last is the one hook reading sets off, when a setting
        // defines it rather than the hooks folder.
        .args(["-c", "core.fsmonitor=false", "-c", "core.hooksPath=NUL"])
        .args(["-c", "hook.post-index-change.enabled=false"])
        .arg("-C")
        .arg(folder)
        .args(args)
        // These two would replace the chosen folder with another repository.
        .env_remove("GIT_DIR")
        .env_remove("GIT_WORK_TREE")
        // Error messages in English, so they can be recognised.
        .env("LC_ALL", "C")
        // Never fetch: in a partial clone, the repository's settings say which program fetches.
        // The second is for a Git too old for the first.
        .env("GIT_NO_LAZY_FETCH", "1")
        .env("GIT_ALLOW_PROTOCOL", "none")
        .creation_flags(CREATE_NO_WINDOW);
    command
}

/// Runs it. A command that fails is still `Ok`: check `output.status`.
fn output(mut command: Command) -> Result<Output, OpenError> {
    command.output().map_err(cannot_run)
}

fn cannot_run(error: std::io::Error) -> OpenError {
    match error.kind() {
        ErrorKind::NotFound => OpenError::GitNotInstalled,
        _ => OpenError::Git(error.to_string()),
    }
}

fn git(folder: &Path, args: &[&str]) -> Result<Output, OpenError> {
    output(command(folder, args))
}

/// A copy of the index for `git diff` to use: it rewrites the index it reads, even with
/// `--no-optional-locks`. Removed when dropped.
struct IndexCopy(PathBuf);

impl IndexCopy {
    fn new(root: &Path) -> Result<Self, OpenError> {
        static NEXT: AtomicUsize = AtomicUsize::new(0);
        let args = ["rev-parse", "--path-format=absolute", "--git-path", "index"];
        let index = read(root, &args)?;
        let copy = Self(std::env::temp_dir().join(format!(
            "crivo-index-{}-{}",
            std::process::id(),
            NEXT.fetch_add(1, Ordering::Relaxed)
        )));
        // `fs::copy` keeps the file's date, which Git uses to spot changes made in the same instant.
        match std::fs::copy(index.trim_end_matches(['\r', '\n']), &copy.0) {
            // No index yet is the same for Git with the copy as without it.
            Err(error) if error.kind() != ErrorKind::NotFound => {
                Err(OpenError::Git(error.to_string()))
            }
            _ => Ok(copy),
        }
    }
}

impl Drop for IndexCopy {
    fn drop(&mut self) {
        let _ = std::fs::remove_file(&self.0);
    }
}

/// What Git printed, without the final line break.
fn text(bytes: &[u8]) -> String {
    // Only line breaks: a folder name can end in a non-breaking space, which is also whitespace.
    String::from_utf8_lossy(bytes)
        .trim_end_matches(['\r', '\n'])
        .to_string()
}

/// What a command that must succeed printed.
fn read(folder: &Path, args: &[&str]) -> Result<String, OpenError> {
    succeeded(command(folder, args))
}

fn succeeded(command: Command) -> Result<String, OpenError> {
    let output = output(command)?;
    if !output.status.success() {
        return Err(OpenError::Git(text(&output.stderr)));
    }
    Ok(String::from_utf8_lossy(&output.stdout).into_owned())
}

/// The last commit the branch and `main` share.
fn merge_base(root: &Path, main: &str) -> Result<String, OpenError> {
    let found = git(root, &["merge-base", main, "HEAD"])?;
    if !found.status.success() {
        let message = text(&found.stderr);
        // Git says nothing when there is none; a branch with no commit yet has no HEAD.
        return Err(
            if message.is_empty() || message.contains("Not a valid object name HEAD") {
                OpenError::NoCommonHistory
            } else {
                OpenError::Git(message)
            },
        );
    }
    Ok(text(&found.stdout))
}

/// All that the app shows of the repository that contains `folder`.
pub fn open_repository(folder: &Path) -> Result<Repository, OpenError> {
    // Before reading: what changes meanwhile is then reported by the next check.
    let state = state(folder);
    let mut repository = read_repository(folder)?;
    let main = main_branch(&repository.root)?;
    repository.main = main
        .trim_start_matches("refs/remotes/")
        .trim_start_matches("refs/heads/")
        .to_string();
    repository.files = changed_files(&repository.root, &main).map_err(|error| match error {
        // Not fetched, on purpose (see `command`): the person can, in their own terminal.
        OpenError::Git(said) if said.contains("lazy fetching disabled") => {
            OpenError::NotDownloaded(repository.main.clone())
        }
        other => other,
    })?;
    set_folders(&repository.root, &mut repository.files)?;
    (repository.plan, repository.plan_unreadable) = read_plan(&repository.root);
    repository.state = state?;
    Ok(repository)
}

/// Gives each untracked file the folders it can be ignored with.
fn set_folders(root: &Path, files: &mut [ChangedFile]) -> Result<(), OpenError> {
    if !files.iter().any(|file| file.untracked) {
        return Ok(());
    }
    // Also what the branch removed: what is new beside it is part of the same change.
    let changed = files.iter().filter(|file| !file.untracked);
    let followed = followed_folders(root, changed.map(|file| file.path.as_str()))?;
    for file in files.iter_mut().filter(|file| file.untracked) {
        file.folders = ignorable(&file.path, &followed);
    }
    Ok(())
}

/// The folders that hold something Git tracks or a change names, in lower case: on Windows, "Src"
/// is the folder Git knows as "src".
fn followed_folders<'a>(
    root: &Path,
    changed: impl Iterator<Item = &'a str>,
) -> Result<HashSet<String>, OpenError> {
    let index = read(root, &["ls-files", "-z"])?;
    let mut followed: HashSet<String> = index
        .split_terminator('\0')
        .flat_map(folders_of)
        .map(str::to_lowercase)
        .collect();
    followed.extend(changed.flat_map(folders_of).map(str::to_lowercase));
    Ok(followed)
}

/// The folders an untracked file can be ignored with: those with nothing Git tracks, so that
/// ignoring one never hides new files among tracked ones.
fn ignorable(path: &str, followed: &HashSet<String>) -> Vec<String> {
    folders_of(path)
        .filter(|folder| !followed.contains(&folder.to_lowercase()))
        .map(str::to_string)
        .collect()
}

/// Every folder that holds `path`, the outermost first, as "a/" and "a/b/".
fn folders_of(path: &str) -> impl Iterator<Item = &str> {
    path.match_indices('/').map(|(at, _)| &path[..=at])
}

/// The plan, and whether it is there but cannot be read.
fn read_plan(root: &Path) -> (Option<String>, bool) {
    match std::fs::read(root.join(PLAN)) {
        Ok(bytes) => (Some(String::from_utf8_lossy(&bytes).into_owned()), false),
        Err(error) => (None, error.kind() != ErrorKind::NotFound),
    }
}

/// Everything that changed since the branch left `main`: committed, not committed and new.
fn changed_files(root: &Path, main: &str) -> Result<Vec<ChangedFile>, OpenError> {
    let base = merge_base(root, main)?;
    // One command for the list and the patch, so that the two cannot disagree.
    // The other flags keep Git's hunks the same whatever the user's settings say.
    let diff = diff_since(
        root,
        &base,
        &[
            "--numstat",
            "--patch",
            "--unified=3",
            "--inter-hunk-context=0",
            "--no-color",
            "--no-ext-diff",
            "--no-textconv",
            "--submodule=short",
        ],
    )?;
    // The records end with an empty field, and the patch follows.
    let (raw, patch) = diff.split_once("\0\0").unwrap_or_default();
    let records = records(raw);
    let chunks = chunks(patch);
    if records.len() != chunks.len() {
        return Err(OpenError::Git(
            "the patch does not match the list of files".into(),
        ));
    }

    let ids: Vec<&str> = records
        .iter()
        // The content of binary files is never loaded.
        .filter(|record| !record.binary)
        .filter_map(|record| record.old_blob.as_deref())
        .collect();
    let mut blobs = blobs(root, &ids)?.into_iter();

    let diffed = records.into_iter().zip(chunks).map(|(mut record, hunks)| {
        let diff = (!record.binary).then(|| {
            let old = match record.old_blob {
                Some(_) => blobs.next().unwrap_or_default(),
                None => record.old_commit.take().unwrap_or_default(),
            };
            FileDiff { old, patch: hunks }
        });
        (record, diff)
    });

    // Files Git does not track yet are not in the diff.
    let untracked = untracked(root)?;
    let new: BTreeMap<&str, _> = untracked
        .split_terminator('\0')
        .filter_map(|path| match read_new(&root.join(path)) {
            // Gone since Git listed it.
            Err(error) if error.kind() == ErrorKind::NotFound => None,
            // One file that cannot be read must not hide the others.
            new => Some((path, new)),
        })
        .collect();

    let mut files = listing(diffed, new.keys().copied());
    for (path, new) in new {
        let Some(file) = files.get_mut(path) else {
            continue;
        };
        let old = file.diff.take().map(|diff| diff.old).unwrap_or_default();
        file.unreadable = new.is_err();
        file.diff = new.ok().flatten().map(|new| FileDiff {
            patch: replacing(&old, &new),
            old,
        });
    }
    let mut files: Vec<ChangedFile> = files.into_values().collect();
    set_versions(root, &mut files)?;
    Ok(files)
}

/// Keeps every `git diff` out of the submodules: to tell whether one has changes of its own, Git
/// works inside it, with settings that can run a program. The commit it points to still compares.
const OUTSIDE_SUBMODULES: &str = "--ignore-submodules=dirty";

/// `git diff` of the files on disk against `base`, with renames found.
fn diff_since(root: &Path, base: &str, options: &[&str]) -> Result<String, OpenError> {
    let index = IndexCopy::new(root)?;
    let mut diff = command(
        root,
        &[
            "-c",
            "diff.suppressBlankEmpty=false",
            "diff",
            "--raw",
            "-z",
            "--no-abbrev",
            "--find-renames",
            OUTSIDE_SUBMODULES,
        ],
    );
    diff.args(options)
        .args([base, "--"])
        .env("GIT_INDEX_FILE", &index.0);
    succeeded(diff)
}

/// The paths Git does not track yet and does not ignore, each ended by a zero byte.
fn untracked(root: &Path) -> Result<String, OpenError> {
    read(root, &["ls-files", "--others", "--exclude-standard", "-z"])
}

/// What changed, by path: what the diff lists and what Git does not track. A file taken out of the
/// index and still on disk is in both: it is one Git tracked, that changed.
fn listing<'a>(
    diffed: impl IntoIterator<Item = (Record, Option<FileDiff>)>,
    untracked: impl IntoIterator<Item = &'a str>,
) -> BTreeMap<String, ChangedFile> {
    let file = |path: String, status, untracked| ChangedFile {
        path,
        status,
        old_path: None,
        diff: None,
        unreadable: false,
        untracked,
        folders: Vec::new(),
        version: String::new(),
    };
    let mut files = BTreeMap::new();
    for (record, diff) in diffed {
        let entry = ChangedFile {
            old_path: record.old_path,
            diff,
            version: record.new_blob.unwrap_or_default(),
            ..file(record.path.clone(), record.status, false)
        };
        files.insert(record.path, entry);
    }
    for path in untracked {
        let entry = files
            .entry(path.to_string())
            .or_insert_with(|| file(path.to_string(), Status::New, true));
        if entry.status == Status::Deleted {
            entry.status = Status::Changed;
        }
    }
    files
}

/// Git's id of each file as it is now. It only computes them: nothing is stored.
fn set_versions(root: &Path, files: &mut [ChangedFile]) -> Result<(), OpenError> {
    let mut to_hash = Vec::new();
    for file in files {
        if file.status == Status::Deleted {
            file.version = "deleted".into();
        } else if !file.unreadable && root.join(&file.path).is_file() {
            to_hash.push(file);
        } else if let Some(diff) = &file.diff {
            // A submodule or a repository inside this one: its patch says where it points.
            file.version = diff.patch.clone();
        }
    }
    let mut next = 0;
    while next < to_hash.len() {
        let rest = &mut to_hash[next..];
        let paths = rest.iter().map(|file| format!("{}\n", file.path)).collect();
        let ids = piped(root, &["hash-object", "--stdin-paths"], paths)?;
        let mut hashed = 0;
        for (file, id) in rest
            .iter_mut()
            .zip(str::from_utf8(&ids).unwrap_or_default().lines())
        {
            file.version = id.to_string();
            hashed += 1;
        }
        // Git stops at the first file it cannot read, such as one another program holds: that one
        // keeps the id the diff gave it, and the others are asked for again.
        next += hashed + 1;
    }
    Ok(())
}

/// One thing in a folder of the project view.
#[derive(Debug, serde::Serialize)]
pub struct Entry {
    pub name: String,
    pub folder: bool,
    /// What `.gitignore`, or Git's other exclude files, leave out.
    pub gitignored: bool,
    /// A link that leads outside the repository: listed, never entered or opened.
    pub outside: bool,
}

/// What one folder of `root` has on disk. `folder` is "" for the root itself, or ends in "/".
pub fn list_folder(root: &Path, folder: &str) -> Result<Vec<Entry>, String> {
    let failed = |error: std::io::Error| error.to_string();
    let real_root = root.canonicalize().map_err(failed)?;
    let real = root.join(folder).canonicalize().map_err(failed)?;
    if !of_the_project(&real_root, &real) {
        return Err(format!("{folder} is not part of the project."));
    }
    let mut entries = Vec::new();
    for found in std::fs::read_dir(&real).map_err(failed)? {
        let found = found.map_err(failed)?;
        let name = found.file_name().to_string_lossy().into_owned();
        if name.eq_ignore_ascii_case(".git") {
            continue;
        }
        let kind = found.file_type().map_err(failed)?;
        // A junction counts as a link too.
        let (folder, outside) = if kind.is_symlink() {
            match found.path().canonicalize() {
                Ok(target) => (target.is_dir(), !of_the_project(&real_root, &target)),
                // It leads nowhere.
                Err(_) => (false, false),
            }
        } else {
            (kind.is_dir(), false)
        };
        entries.push(Entry {
            name,
            folder,
            gitignored: false,
            outside,
        });
    }
    entries.sort_by(|a, b| a.name.cmp(&b.name));
    mark_gitignored(root, folder, &mut entries).map_err(|error| error.to_string())?;
    Ok(entries)
}

/// Whether `real` is in the repository and not in a `.git` folder. Both are canonical paths: `..`,
/// junctions and short names are all followed by then.
fn of_the_project(real_root: &Path, real: &Path) -> bool {
    real.strip_prefix(real_root)
        .is_ok_and(|rest| rest.iter().all(|name| !name.eq_ignore_ascii_case(".git")))
}

/// Asks Git which of them it excludes. Behind a link, or in a submodule, it answers with an error
/// and nothing is marked.
fn mark_gitignored(root: &Path, folder: &str, entries: &mut [Entry]) -> Result<(), OpenError> {
    if entries.is_empty() {
        return Ok(());
    }
    let path = |entry: &Entry| format!("{folder}{}", entry.name);
    let asked = entries.iter().map(|entry| path(entry) + "\0").collect();
    let said = piped(root, &["check-ignore", "-z", "--stdin"], asked)?;
    let said = String::from_utf8_lossy(&said);
    let gitignored: HashSet<&str> = said.split_terminator('\0').collect();
    for entry in entries {
        entry.gitignored = gitignored.contains(path(entry).as_str());
    }
    Ok(())
}

/// The text of one file of `root`, as it is on disk. `None` when it is binary. Nothing outside
/// the repository is read, however the path is written.
pub fn read_file(root: &Path, path: &str) -> Result<Option<String>, String> {
    // The real places: `..`, an absolute path and a junction are all followed first.
    let real = |path: &Path| path.canonicalize().map_err(|error| error.to_string());
    let file = real(&root.join(path))?;
    if !file.starts_with(real(root)?) {
        return Err(format!("{path} is outside the repository."));
    }
    read_new(&file).map_err(|error| error.to_string())
}

/// What a file Git does not track has on disk. `None` when it is binary.
fn read_new(path: &Path) -> std::io::Result<Option<String>> {
    // A repository inside this one is listed as a folder.
    if path.is_dir() {
        return Ok(Some(String::new()));
    }
    read_text(std::fs::File::open(path)?)
}

fn read_text(mut file: impl Read) -> std::io::Result<Option<String>> {
    // Git's own rule: a NUL byte near the start means binary. The rest of one is never read.
    let mut bytes = Vec::new();
    file.by_ref().take(8000).read_to_end(&mut bytes)?;
    if bytes.contains(&0) {
        return Ok(None);
    }
    file.read_to_end(&mut bytes)?;
    Ok(Some(String::from_utf8_lossy(&bytes).into_owned()))
}

/// A hunk that takes out every line of `old` and puts in every line of `new`, as Git writes it.
fn replacing(old: &str, new: &str) -> String {
    // shortcut: only for files with no diff from Git, so it does not look for common lines.
    if old == new.replace("\r\n", "\n") {
        return String::new();
    }
    let range = |count: usize| format!("{},{count}", usize::from(count > 0));
    let lines = |sign: char, text: &str| {
        let mut lines: String = text
            .split_inclusive('\n')
            .map(|line| format!("{sign}{line}"))
            .collect();
        if !text.is_empty() && !text.ends_with('\n') {
            lines.push_str("\n\\ No newline at end of file\n");
        }
        lines
    };
    format!(
        "@@ -{} +{} @@\n{}{}",
        range(old.split_inclusive('\n').count()),
        range(new.split_inclusive('\n').count()),
        lines('-', old),
        lines('+', new)
    )
}

/// One file of `git diff --raw -z`.
struct Record {
    path: String,
    status: Status,
    old_path: Option<String>,
    /// The id of the file at the merge-base, when there is one to read.
    old_blob: Option<String>,
    /// What a submodule pointed to at the merge-base: it has no file to read.
    old_commit: Option<String>,
    /// The id of the file as it is now, which Git only knows when it is the one in the index.
    new_blob: Option<String>,
    binary: bool,
}

/// Each record is `:oldmode newmode oldid newid status`, then the path, or both paths of a rename.
/// After them comes `--numstat`: `added\tdeleted\tpath`, with `-` for the counts of a binary file.
/// Only that says it of a file whose content did not change: the patch has no "Binary files" line.
fn records(raw: &str) -> Vec<Record> {
    let mut records: Vec<Record> = Vec::new();
    let mut fields = raw.split_terminator('\0');
    while let Some(record) = fields.next() {
        if let [added, _, path] = record.splitn(3, '\t').collect::<Vec<_>>()[..] {
            // A rename has no path here: the old and the new one follow.
            let path = match path {
                "" => fields.nth(1).unwrap_or_default(),
                path => path,
            };
            if added == "-"
                && let Some(found) = records.iter_mut().find(|r| r.path == path)
            {
                found.binary = true;
            }
            continue;
        }
        let parts: Vec<&str> = record.split(' ').collect();
        let (old_mode, old_id, code) = (parts[0], parts[2], parts[4]);
        let (new_mode, new_id) = (parts[1], parts[3]);
        // All zeros stands for "not known": the file on disk differs from the index, or is gone.
        let known = new_mode != "160000" && new_id.bytes().any(|digit| digit != b'0');
        let submodule = old_mode == ":160000";
        let status = match code {
            "A" => Status::New,
            "D" => Status::Deleted,
            // R, then how similar the two files are.
            _ if code.starts_with('R') => Status::Renamed,
            _ => Status::Changed,
        };
        let mut path = fields.next().unwrap_or_default().to_string();
        let mut old_path = None;
        if status == Status::Renamed {
            let new = fields.next().unwrap_or_default().to_string();
            old_path = Some(std::mem::replace(&mut path, new));
        }
        records.push(Record {
            path,
            status,
            old_path,
            old_blob: (status != Status::New && !submodule).then(|| old_id.to_string()),
            old_commit: submodule.then(|| format!("Subproject commit {old_id}\n")),
            new_blob: known.then(|| new_id.to_string()),
            binary: false,
        });
    }
    records
}

/// The hunks of each file of a patch, in the order of the records.
fn chunks(patch: &str) -> Vec<String> {
    let mut chunks: Vec<String> = Vec::new();
    let mut in_hunks = false;
    let mut header = "";
    for line in patch.split_inclusive('\n') {
        if line.starts_with("diff --git ") {
            // A file that changed type comes in two parts, under the same header.
            if line != header {
                chunks.push(String::new());
                header = line;
            }
            in_hunks = false;
            continue;
        }
        in_hunks |= line.starts_with("@@ ");
        let Some(chunk) = chunks.last_mut() else {
            continue;
        };
        if in_hunks {
            chunk.push_str(line);
        }
    }
    chunks
}

/// The content of each blob, all from one `git cat-file`.
fn blobs(root: &Path, ids: &[&str]) -> Result<Vec<String>, OpenError> {
    let input: String = ids.iter().map(|id| format!("{id}\n")).collect();
    let output = piped(root, &["cat-file", "--batch"], input)?;

    // Each answer is `id blob size`, a line break, the content and another line break.
    let mut rest = output.as_slice();
    let mut next = || {
        let end = rest.iter().position(|&byte| byte == b'\n')?;
        let header = std::str::from_utf8(&rest[..end]).ok()?;
        let size: usize = header.rsplit(' ').next()?.parse().ok()?;
        let content = rest.get(end + 1..end + 1 + size)?;
        let content = String::from_utf8_lossy(content).into_owned();
        rest = rest.get(end + size + 2..)?;
        Some(content)
    };
    ids.iter()
        .map(|_| next().ok_or_else(|| OpenError::Git("could not read the old files".into())))
        .collect()
}

/// What Git answers to `input`, given on its standard input.
fn piped(root: &Path, args: &[&str], input: String) -> Result<Vec<u8>, OpenError> {
    let mut command = command(root, args);
    command.stdin(Stdio::piped()).stdout(Stdio::piped());
    let mut child = command.spawn().map_err(cannot_run)?;
    let mut stdin = child.stdin.take().expect("stdin is piped");
    // From another thread: Git answers while it reads, and a full pipe would stall both sides.
    let writer = std::thread::spawn(move || stdin.write_all(input.as_bytes()));
    let output = child.wait_with_output().map_err(cannot_run)?;
    let _ = writer.join();
    Ok(output.stdout)
}

/// Everything that a refresh could show differently, without reading what is in the files.
// shortcut: ten Git processes, about 0.4 s on the PC, off the interface thread. Ask one
// `git status` instead if the laptop feels it.
pub fn state(folder: &Path) -> Result<State, OpenError> {
    let repository = read_repository(folder)?;
    let root = &repository.root;
    // A repository that cannot be shown is news too: Refresh then says why.
    let base = match main_branch(root).and_then(|main| merge_base(root, &main)) {
        Ok(base) => base,
        Err(error) => {
            return Ok(State {
                tracked: format!("{}\0{error}", repository.branch),
                untracked: Vec::new(),
            });
        }
    };
    let head = read(root, &["rev-parse", "HEAD"])?;
    let changed = diff_since(root, &base, &[])?;
    let untracked = untracked(root)?;

    // Size and date tell that a file already in the list was written again.
    let stamp = |path: &str| {
        std::fs::metadata(root.join(path))
            .map(|metadata| format!("{}:{:?}", metadata.len(), metadata.modified().ok()))
            .unwrap_or_default()
    };
    let mut tracked = format!("{}\0{base}\0{head}\0{changed}", repository.branch);
    let changed = records(&changed);
    // The plan is kept out of Git, so it is not in either list.
    for path in changed
        .iter()
        .map(|record| record.path.as_str())
        .chain([PLAN])
    {
        tracked += &format!("\0{}", stamp(path));
    }
    let followed = if untracked.is_empty() {
        HashSet::new()
    } else {
        followed_folders(root, changed.iter().map(|record| record.path.as_str()))?
    };
    let untracked = untracked
        .split_terminator('\0')
        .map(|path| Untracked {
            path: path.to_string(),
            stamp: stamp(path),
            folders: ignorable(path, &followed),
        })
        .collect();
    Ok(State { tracked, untracked })
}

/// The changed files as a request to the Agent began: each one's version.
#[derive(Debug, serde::Serialize, serde::Deserialize)]
pub struct Snapshot {
    files: BTreeMap<String, String>,
    branch: String,
    /// Each branch's last commit.
    tips: BTreeMap<String, String>,
}

/// What a request did, and the plan as it left it.
#[derive(Debug, serde::Serialize)]
pub struct Changes {
    pub branch: String,
    /// `.crivo/revisao.md`, if the file is there.
    pub plan: Option<String>,
    pub plan_unreadable: bool,
    pub files: Vec<Touched>,
}

#[derive(Debug, serde::Serialize)]
pub struct Touched {
    pub path: String,
    pub untracked: bool,
    pub folders: Vec<String>,
}

/// What `changed_files` lists, without reading what is in the files: asked at each request.
fn versions(root: &Path) -> Result<BTreeMap<String, ChangedFile>, OpenError> {
    let base = merge_base(root, &main_branch(root)?)?;
    let records = records(&diff_since(root, &base, &[])?);
    let untracked = untracked(root)?;
    let files = listing(
        records.into_iter().map(|record| (record, None)),
        untracked.split_terminator('\0'),
    );
    let mut files: Vec<ChangedFile> = files.into_values().collect();
    set_versions(root, &mut files)?;
    Ok(files
        .into_iter()
        .map(|file| (file.path.clone(), file))
        .collect())
}

pub fn snapshot(folder: &Path) -> Result<Snapshot, OpenError> {
    let repository = read_repository(folder)?;
    let files = versions(&repository.root)?;
    let format = "--format=%(objectname) %(refname)";
    let heads = read(&repository.root, &["for-each-ref", format, "refs/heads/"])?;
    let tips = heads
        .lines()
        .filter_map(|line| line.split_once(" refs/heads/"))
        .map(|(commit, branch)| (branch.to_string(), commit.to_string()))
        .collect();
    Ok(Snapshot {
        branch: repository.branch,
        tips,
        files: files
            .into_values()
            .map(|file| (file.path, file.version))
            .collect(),
    })
}

/// The changed files that the request changed: not those that were already as they are now.
pub fn changed_since(folder: &Path, before: &Snapshot) -> Result<Changes, OpenError> {
    let repository = read_repository(folder)?;
    let root = &repository.root;
    // On a branch that was already there, what that branch had committed is not the request's.
    let tip = before.tips.get(&repository.branch);
    let differs = match tip.filter(|_| repository.branch != before.branch) {
        Some(tip) => Some(read(
            root,
            &["diff", "--name-only", "-z", OUTSIDE_SUBMODULES, tip, "--"],
        )?),
        None => None,
    };
    let differs: Option<Vec<&str>> = differs
        .as_deref()
        .map(|d| d.split_terminator('\0').collect());
    let mut files: Vec<ChangedFile> = versions(root)?.into_values().collect();
    set_folders(root, &mut files)?;
    let files = files
        .into_iter()
        .filter(|file| before.files.get(&file.path) != Some(&file.version))
        .filter(|file| file.untracked || differs.as_ref().is_none_or(|d| d.contains(&&*file.path)))
        .map(|file| Touched {
            path: file.path,
            untracked: file.untracked,
            folders: file.folders,
        })
        .collect();
    let (plan, plan_unreadable) = read_plan(root);
    Ok(Changes {
        plan,
        plan_unreadable,
        branch: repository.branch,
        files,
    })
}

#[derive(Debug, serde::Serialize)]
pub struct Hit {
    pub path: String,
    /// From 1.
    pub line: u32,
    pub text: String,
}

#[derive(Debug, serde::Serialize)]
pub struct Search {
    pub hits: Vec<Hit>,
    /// There are more than `MOST_HITS`; the rest were not read.
    pub more: bool,
}

const MOST_HITS: usize = 1000;

/// The lines with `text`, as typed but in any case, in every file of `root` that Git does not ignore.
pub fn search(root: &Path, text: &str) -> Result<Search, OpenError> {
    let mut grep = command(
        root,
        &[
            "grep",
            "-n",
            // Where in the line the text is, to cut a huge one around it.
            "--column",
            "-z",
            // Binary files have no lines to show.
            "-I",
            "-F",
            "-i",
            "--untracked",
            "--no-color",
            // The user's settings must not bring in what `--untracked` cannot search.
            "--no-recurse-submodules",
            "--full-name",
            "-e",
        ],
    );
    grep.arg(text);
    // Every line holds nothing.
    if text.is_empty() {
        return Ok(Search {
            hits: Vec::new(),
            more: false,
        });
    }
    let failed = |error: std::io::Error| OpenError::Git(error.to_string());
    grep.stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());
    let mut running = grep.spawn().map_err(failed)?;
    // Drained on the side: a pipe full of warnings would hold Git, and the search with it.
    let mut warnings = running.stderr.take().expect("piped");
    let warnings = std::thread::spawn(move || {
        let mut bytes = Vec::new();
        let _ = warnings.read_to_end(&mut bytes);
        bytes
    });
    // Read as it comes: a common word can have millions of hits, and only the first are wanted.
    let mut lines = BufReader::new(running.stdout.take().expect("piped")).split(b'\n');
    let mut hits = Vec::new();
    let mut more = false;
    for record in lines.by_ref() {
        let record = record.map_err(failed)?;
        let Some(hit) = hit(&record) else { continue };
        if hits.len() == MOST_HITS {
            more = true;
            break;
        }
        hits.push(hit);
    }
    drop(lines);
    if more {
        // It would go on writing to a pipe nobody reads.
        let _ = running.kill();
    }
    let ended = running.wait().map_err(failed)?;
    let warnings = warnings.join().unwrap_or_default();
    // 1 is "nothing found"; a file that cannot be read still leaves the others.
    if hits.is_empty() && !matches!(ended.code(), Some(0 | 1)) {
        return Err(OpenError::Git(self::text(&warnings)));
    }
    Ok(Search { hits, more })
}

/// One line of `git grep -n --column -z`: path, line, column and the line, told apart by zero
/// bytes.
fn hit(record: &[u8]) -> Option<Hit> {
    let mut fields = record.splitn(4, |byte| *byte == 0);
    let path = String::from_utf8_lossy(fields.next()?).into_owned();
    let line = std::str::from_utf8(fields.next()?).ok()?.parse().ok()?;
    let column: usize = std::str::from_utf8(fields.next()?).ok()?.parse().ok()?;
    let text = around(fields.next()?, column.saturating_sub(1));
    Some(Hit { path, line, text })
}

/// At most 240 bytes of `line`, from a little before `at`, without cutting a character in two.
fn around(line: &[u8], at: usize) -> String {
    let boundary = |mut at: usize| {
        // The bytes that continue a UTF-8 character start with the bits 10.
        while at < line.len() && line[at] & 0xC0 == 0x80 {
            at += 1;
        }
        at.min(line.len())
    };
    let from = boundary(at.saturating_sub(60));
    let mut to = (from + 240).min(line.len());
    while to < line.len() && line[to] & 0xC0 == 0x80 {
        to -= 1;
    }
    String::from_utf8_lossy(&line[from..to])
        .trim_end_matches('\r')
        .to_string()
}

/// A filter or a hook in the repository's own settings is a program Git runs to read it. A clone
/// brings none; a folder copied with its `.git` can. Those of the person's settings are theirs.
/// Submodules have settings of their own, which nothing reaches (see `OUTSIDE_SUBMODULES`).
fn ask_about_filters(root: &Path) -> Result<(), OpenError> {
    // The `lfs` ones are what the LFS filter, a filter of the person's, runs on the way. Hooks are
    // turned off, but one named after the event takes over the setting that does it.
    let filters = r"^(filter\..*\.(clean|process)|lfs\..*\.clean|hook\..*\.command)$";
    let found = git(
        root,
        &["config", "-z", "--show-scope", "--get-regexp", filters],
    )?;
    // 1 is "none"; anything else must not pass for it.
    if !matches!(found.status.code(), Some(0 | 1)) {
        return Err(OpenError::Git(text(&found.stderr)));
    }
    // A scope, then the key and the value, which can have line breaks of its own.
    let listed = String::from_utf8_lossy(&found.stdout);
    let mut fields = listed.split_terminator('\0');
    let mut own = Vec::new();
    while let (Some(scope), Some(setting)) = (fields.next(), fields.next()) {
        if matches!(scope, "local" | "worktree") {
            let (key, value) = setting.split_once('\n').unwrap_or((setting, ""));
            // Shown whole, on one line.
            let value = value.replace('\n', r"\n").replace('\r', r"\r");
            own.push(format!("{key} {value}"));
        }
    }
    if own.is_empty() {
        return Ok(());
    }
    let asked = format!("{OWN_PROGRAMS}\n{}\n\n{}", own.join("\n"), root.display());
    if TRUSTED.lock().unwrap().contains(&asked) {
        return Ok(());
    }
    Err(OpenError::OwnPrograms(asked))
}

/// The person answered "yes" to `asked`, the message of an `OwnPrograms`.
pub fn trust(asked: String) {
    TRUSTED.lock().unwrap().push(asked);
}

/// The repository that contains `folder`: its root and current branch.
fn read_repository(folder: &Path) -> Result<Repository, OpenError> {
    let top = git(folder, &["rev-parse", "--show-toplevel"])?;
    if !top.status.success() {
        let message = text(&top.stderr);
        return Err(if message.contains("not a git repository") {
            OpenError::NotARepository
        } else if message.contains("must be run in a work tree") {
            OpenError::NoWorkTree
        } else {
            OpenError::Git(message)
        });
    }
    let root = PathBuf::from(text(&top.stdout));
    // Before anything that reads a file.
    ask_about_filters(&root)?;

    let symbolic = git(&root, &["symbolic-ref", "-q", "HEAD"])?;
    let branch = if symbolic.status.success() {
        // Not `--short`: it answers "heads/main" when a tag is also called "main".
        let full = text(&symbolic.stdout);
        full.strip_prefix("refs/heads/")
            .unwrap_or(&full)
            .to_string()
    } else {
        // No branch: HEAD points straight at a commit.
        let hash = git(&root, &["rev-parse", "--short", "HEAD"])?;
        if !hash.status.success() {
            return Err(OpenError::Git(text(&hash.stderr)));
        }
        format!("detached at {}", text(&hash.stdout))
    };
    Ok(Repository {
        root,
        branch,
        main: String::new(),
        files: Vec::new(),
        plan: None,
        plan_unreadable: false,
        state: State::default(),
    })
}

/// Full name of the main branch: where `origin/HEAD` points, else `main`, else `master`.
fn main_branch(root: &Path) -> Result<String, OpenError> {
    let origin = git(root, &["symbolic-ref", "-q", "refs/remotes/origin/HEAD"])?;
    let origin = origin.status.success().then(|| text(&origin.stdout));

    let candidates = origin
        .into_iter()
        .chain(["refs/heads/main".into(), "refs/heads/master".into()]);
    for name in candidates {
        // The branch `origin/HEAD` points to may no longer exist.
        if git(root, &["rev-parse", "--verify", "-q", &name])?
            .status
            .success()
        {
            return Ok(name);
        }
    }
    // Without a single commit there cannot be a main branch yet: say that instead.
    let commits = git(root, &["rev-list", "-n", "1", "--all"])?;
    if commits.status.success() && commits.stdout.is_empty() {
        return Err(OpenError::NoCommits);
    }
    Err(OpenError::NoMainBranch)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;

    /// A folder in %TEMP%, removed when the test ends.
    struct TempDir(PathBuf);

    impl TempDir {
        fn new() -> Self {
            static NEXT: AtomicUsize = AtomicUsize::new(0);
            let name = format!(
                "crivo test ção {} {}",
                std::process::id(),
                NEXT.fetch_add(1, Ordering::Relaxed)
            );
            let path = std::env::temp_dir().join(name);
            fs::create_dir_all(&path).unwrap();
            Self(path)
        }
    }

    impl Drop for TempDir {
        fn drop(&mut self) {
            // Git objects are read-only, which can leave files behind; not worth failing a test.
            let _ = fs::remove_dir_all(&self.0);
        }
    }

    fn run(folder: &Path, args: &[&str]) {
        let output = git(folder, args).unwrap();
        assert!(
            output.status.success(),
            "{args:?}: {}",
            text(&output.stderr)
        );
    }

    fn commit(folder: &Path) {
        run(
            folder,
            &[
                "-c",
                "user.name=Test",
                "-c",
                "user.email=test@example.com",
                "-c",
                "commit.gpgsign=false",
                "commit",
                "--allow-empty",
                "--no-verify",
                "-m",
                "test",
            ],
        );
    }

    /// A repository with one commit on `branch`.
    fn repository(branch: &str) -> TempDir {
        let dir = TempDir::new();
        run(&dir.0, &["init", "-q", "-b", branch]);
        commit(&dir.0);
        dir
    }

    fn write(folder: &Path, name: &str, content: &str) {
        let path = folder.join(name);
        fs::create_dir_all(path.parent().unwrap()).unwrap();
        fs::write(path, content).unwrap();
    }

    fn commit_all(folder: &Path) {
        run(folder, &["add", "-A"]);
        commit(folder);
    }

    /// A repository on a branch "work" that left "main" with `files` in it.
    fn branched(files: &[&str]) -> TempDir {
        let dir = repository("main");
        for name in files {
            write(&dir.0, name, &format!("content of {name}\n"));
        }
        commit_all(&dir.0);
        run(&dir.0, &["checkout", "-q", "-b", "work"]);
        dir
    }

    /// The list the app shows when it opens `folder`, one "status path" per file.
    fn listed(folder: &Path) -> Vec<String> {
        open_repository(folder)
            .unwrap()
            .files
            .iter()
            .map(|file| match &file.old_path {
                Some(old) => format!("{:?} {old} -> {}", file.status, file.path),
                None => format!("{:?} {}", file.status, file.path),
            })
            .collect()
    }

    /// What the app gets for `path` when it opens `folder`.
    fn diff_of(folder: &Path, path: &str) -> Option<FileDiff> {
        open_repository(folder)
            .unwrap()
            .files
            .into_iter()
            .find(|file| file.path == path)
            .unwrap_or_else(|| panic!("{path} is not listed"))
            .diff
    }

    fn text_diff(old: &str, patch: &str) -> Option<FileDiff> {
        Some(FileDiff {
            old: old.to_string(),
            patch: patch.to_string(),
        })
    }

    #[test]
    fn main_branch_follows_origin_head() {
        let dir = repository("main");
        run(&dir.0, &["update-ref", "refs/remotes/origin/trunk", "HEAD"]);
        run(
            &dir.0,
            &[
                "symbolic-ref",
                "refs/remotes/origin/HEAD",
                "refs/remotes/origin/trunk",
            ],
        );
        assert_eq!(main_branch(&dir.0).unwrap(), "refs/remotes/origin/trunk");

        run(&dir.0, &["update-ref", "-d", "refs/remotes/origin/trunk"]);
        assert_eq!(main_branch(&dir.0).unwrap(), "refs/heads/main");
    }

    /// What `list_folder` says of each entry: "name/" for a folder.
    fn entries(root: &Path, folder: &str) -> Vec<String> {
        list_folder(root, folder)
            .unwrap()
            .iter()
            .map(|entry| {
                let slash = if entry.folder { "/" } else { "" };
                let ignored = if entry.gitignored { " ignored" } else { "" };
                let outside = if entry.outside { " outside" } else { "" };
                format!("{}{slash}{ignored}{outside}", entry.name)
            })
            .collect()
    }

    #[test]
    fn a_folder_lists_all_that_is_on_disk_but_the_git_folder() {
        let dir = branched(&["kept.txt", "gone.txt", "src/old.rs"]);
        write(&dir.0, ".gitignore", "node_modules/\n.env\n");
        write(&dir.0, ".env", "secret\n");
        write(&dir.0, "node_modules/pkg/index.js", "\n");
        fs::create_dir(dir.0.join("empty")).unwrap();
        fs::remove_file(dir.0.join("gone.txt")).unwrap();
        run(&dir.0, &["init", "-q", "inner"]);
        write(&dir.0, "inner/file.txt", "\n");

        assert_eq!(
            entries(&dir.0, ""),
            [
                ".env ignored",
                ".gitignore",
                "empty/",
                "inner/",
                "kept.txt",
                "node_modules/ ignored",
                "src/"
            ]
        );
        assert_eq!(entries(&dir.0, "node_modules/pkg/"), ["index.js ignored"]);
        assert_eq!(entries(&dir.0, "inner/"), ["file.txt"]);
    }

    /// A junction needs no privileges, unlike a symbolic link.
    fn junction(folder: &Path, name: &str, target: &Path) {
        let status = std::process::Command::new("cmd")
            .args(["/c", "mklink", "/J", name])
            .arg(target)
            .current_dir(folder)
            .output()
            .unwrap()
            .status;
        assert!(status.success());
    }

    #[test]
    fn nothing_outside_the_repository_or_in_the_git_folder_is_listed() {
        let outside = TempDir::new();
        write(&outside.0, "secret.txt", "secret\n");
        let dir = branched(&["src/a.rs"]);
        junction(&dir.0, "door", &outside.0);
        junction(&dir.0, "back", &dir.0.join("src"));
        junction(&dir.0, "gitdoor", &dir.0.join(".git"));

        assert_eq!(
            entries(&dir.0, ""),
            ["back/", "door/ outside", "gitdoor/ outside", "src/"]
        );
        assert_eq!(entries(&dir.0, "back/"), ["a.rs"]);
        let absolute = format!("{}/", outside.0.display());
        for folder in ["door/", "../", ".git/", ".GIT/refs/", "gitdoor/", &absolute] {
            assert!(list_folder(&dir.0, folder).is_err(), "{folder} was listed");
        }
    }

    #[test]
    fn main_branch_falls_back_to_main() {
        let dir = repository("main");
        assert_eq!(main_branch(&dir.0).unwrap(), "refs/heads/main");
    }

    #[test]
    fn main_branch_falls_back_to_master() {
        let dir = repository("master");
        assert_eq!(main_branch(&dir.0).unwrap(), "refs/heads/master");
    }

    #[test]
    fn main_branch_missing() {
        let dir = repository("work");
        assert!(matches!(main_branch(&dir.0), Err(OpenError::NoMainBranch)));
    }

    fn assert_same_folder(a: &Path, b: &Path) {
        assert_eq!(fs::canonicalize(a).unwrap(), fs::canonicalize(b).unwrap());
    }

    #[test]
    fn read_repository_resolves_a_subfolder_to_the_root() {
        let dir = repository("feat/name");
        let sub = dir.0.join("sub folder");
        fs::create_dir(&sub).unwrap();

        let found = read_repository(&sub).unwrap();

        assert_eq!(found.branch, "feat/name");
        assert_same_folder(&found.root, &dir.0);
    }

    #[test]
    fn read_repository_with_a_detached_head() {
        let dir = repository("main");
        run(&dir.0, &["checkout", "-q", "--detach"]);
        let hash = text(
            &git(&dir.0, &["rev-parse", "--short", "HEAD"])
                .unwrap()
                .stdout,
        );

        let found = read_repository(&dir.0).unwrap();

        assert_eq!(found.branch, format!("detached at {hash}"));
    }

    #[test]
    fn read_repository_without_commits() {
        let dir = TempDir::new();
        run(&dir.0, &["init", "-q", "-b", "main"]);

        assert_eq!(read_repository(&dir.0).unwrap().branch, "main");
    }

    #[test]
    fn read_repository_outside_a_repository() {
        let dir = TempDir::new();

        assert!(matches!(
            read_repository(&dir.0),
            Err(OpenError::NotARepository)
        ));
    }

    /// What the app gets when it opens `folder`: the branch, or the message on screen.
    fn open(folder: &Path) -> Result<String, String> {
        open_repository(folder)
            .map(|repository| repository.branch)
            .map_err(|error| error.to_string())
    }

    #[test]
    fn a_tag_with_the_branch_name_does_not_change_it() {
        let dir = repository("main");
        run(&dir.0, &["tag", "--no-sign", "main"]);

        assert_eq!(open(&dir.0), Ok("main".to_string()));
    }

    #[test]
    fn a_repository_without_commits_says_so() {
        let dir = TempDir::new();
        run(&dir.0, &["init", "-q", "-b", "main"]);

        assert_eq!(
            open(&dir.0),
            Err("This repository has no commits yet.".to_string())
        );
    }

    #[test]
    fn a_folder_without_working_files_says_so() {
        let dir = repository("main");
        let bare = TempDir::new();
        run(&bare.0, &["init", "-q", "--bare"]);
        let message: Result<String, String> = Err(
            "This folder has no working files: it is a .git folder or a bare repository. \
             Open the project folder instead."
                .to_string(),
        );

        assert_eq!(
            [open(&dir.0.join(".git")), open(&bare.0)],
            [message.clone(), message]
        );
    }

    #[test]
    fn git_dir_in_the_environment_is_ignored() {
        // GIT_DIR counts for a whole process, so the test runs itself again in a child.
        if let (Ok(plain), Ok(chosen)) = (std::env::var("PLAIN"), std::env::var("CHOSEN")) {
            assert_eq!(
                [open(Path::new(&plain)), open(Path::new(&chosen))],
                [
                    Err("This folder is not a Git repository.".to_string()),
                    Ok("main".to_string())
                ]
            );
            return;
        }
        let other = repository("main");
        run(&other.0, &["checkout", "-q", "-b", "other"]);
        let chosen = repository("main");
        let plain = TempDir::new();

        let child = Command::new(std::env::current_exe().unwrap())
            .args([
                "--exact",
                "git::tests::git_dir_in_the_environment_is_ignored",
            ])
            .env("GIT_DIR", other.0.join(".git"))
            .env("PLAIN", &plain.0)
            .env("CHOSEN", &chosen.0)
            .output()
            .unwrap();

        let output = String::from_utf8_lossy(&child.stdout);
        assert!(
            child.status.success() && output.contains("1 passed"),
            "{output}"
        );
    }

    #[test]
    fn a_folder_name_ending_in_a_non_breaking_space_opens() {
        let dir = TempDir::new();
        let folder = dir.0.join("name\u{a0}");
        fs::create_dir(&folder).unwrap();
        run(&folder, &["init", "-q", "-b", "main"]);
        commit(&folder);

        assert_eq!(open(&folder), Ok("main".to_string()));
    }

    #[test]
    fn git_work_tree_in_the_environment_is_ignored() {
        // GIT_WORK_TREE counts for a whole process, so the test runs itself again in a child.
        if let Ok(chosen) = std::env::var("CHOSEN") {
            assert_eq!(open(Path::new(&chosen)), Ok("main".to_string()));
            return;
        }
        let other = repository("main");
        run(&other.0, &["checkout", "-q", "-b", "other"]);
        let chosen = repository("main");

        let child = Command::new(std::env::current_exe().unwrap())
            .args([
                "--exact",
                "git::tests::git_work_tree_in_the_environment_is_ignored",
            ])
            .env("GIT_WORK_TREE", &other.0)
            .env("CHOSEN", &chosen.0)
            .output()
            .unwrap();

        let output = String::from_utf8_lossy(&child.stdout);
        assert!(
            child.status.success() && output.contains("1 passed"),
            "{output}"
        );
    }

    #[test]
    fn a_file_committed_on_the_branch_is_listed_as_new() {
        let dir = branched(&[]);
        write(&dir.0, "added.txt", "one\n");
        commit_all(&dir.0);

        assert_eq!(listed(&dir.0), ["New added.txt"]);
    }

    #[test]
    fn uncommitted_changes_and_deletions_are_listed() {
        let dir = branched(&["edited.txt", "removed.txt", "staged.txt"]);
        write(&dir.0, "edited.txt", "another\n");
        fs::remove_file(dir.0.join("removed.txt")).unwrap();
        write(&dir.0, "staged.txt", "another\n");
        run(&dir.0, &["add", "staged.txt"]);

        assert_eq!(
            listed(&dir.0),
            [
                "Changed edited.txt",
                "Deleted removed.txt",
                "Changed staged.txt"
            ]
        );
    }

    #[test]
    fn new_files_not_yet_added_are_listed_and_ignored_ones_are_not() {
        let dir = branched(&[]);
        write(&dir.0, ".gitignore", "secret.txt\n");
        commit_all(&dir.0);
        write(&dir.0, "secret.txt", "ignored\n");
        write(&dir.0, "folder/fresh.txt", "new\n");

        assert_eq!(listed(&dir.0), ["New .gitignore", "New folder/fresh.txt"]);
    }

    #[test]
    fn a_renamed_file_keeps_its_old_path() {
        let dir = branched(&["old.txt"]);
        // The user's Git may have rename detection turned off.
        run(&dir.0, &["config", "diff.renames", "false"]);
        run(&dir.0, &["mv", "old.txt", "renamed.txt"]);

        assert_eq!(listed(&dir.0), ["Renamed old.txt -> renamed.txt"]);
    }

    #[test]
    fn what_landed_on_the_main_branch_afterwards_is_not_listed() {
        let dir = branched(&[]);
        write(&dir.0, "mine.txt", "mine\n");
        commit_all(&dir.0);
        run(&dir.0, &["checkout", "-q", "main"]);
        write(&dir.0, "theirs.txt", "theirs\n");
        commit_all(&dir.0);
        run(&dir.0, &["checkout", "-q", "work"]);

        assert_eq!(listed(&dir.0), ["New mine.txt"]);
    }

    #[test]
    fn a_branch_with_no_history_in_common_says_so() {
        let dir = repository("main");
        run(&dir.0, &["checkout", "-q", "--orphan", "apart"]);
        let message = Err("This branch has no history in common with the main branch.".to_string());

        // Before and after its first commit.
        assert_eq!(open(&dir.0), message);
        // A file of its own: an empty commit made in the same second would equal main's.
        write(&dir.0, "own.txt", "own\n");
        commit_all(&dir.0);
        assert_eq!(open(&dir.0), message);
    }

    #[test]
    fn a_file_removed_from_the_index_but_kept_on_disk_is_listed_once() {
        let dir = branched(&["kept.txt"]);
        run(&dir.0, &["rm", "-q", "--cached", "kept.txt"]);

        assert_eq!(listed(&dir.0), ["Changed kept.txt"]);
    }

    #[test]
    fn names_with_accents_and_spaces_are_listed_whole() {
        let dir = branched(&["relatório antigo.txt"]);
        run(
            &dir.0,
            &["mv", "relatório antigo.txt", "relatório novo.txt"],
        );
        write(&dir.0, "uma pasta/são três.txt", "new\n");

        assert_eq!(
            listed(&dir.0),
            [
                "Renamed relatório antigo.txt -> relatório novo.txt",
                "New uma pasta/são três.txt"
            ]
        );
    }

    #[test]
    fn the_list_is_compared_with_the_branch_origin_head_points_to() {
        let dir = branched(&[]);
        write(&dir.0, "pushed.txt", "pushed\n");
        commit_all(&dir.0);
        run(&dir.0, &["update-ref", "refs/remotes/origin/trunk", "HEAD"]);
        run(
            &dir.0,
            &[
                "symbolic-ref",
                "refs/remotes/origin/HEAD",
                "refs/remotes/origin/trunk",
            ],
        );
        write(&dir.0, "later.txt", "later\n");
        commit_all(&dir.0);

        assert_eq!(listed(&dir.0), ["New later.txt"]);
    }

    #[test]
    fn opening_a_repository_does_not_write_its_index() {
        let dir = branched(&["touched.txt"]);
        // Same content, another date: `git diff` would rewrite the index to record it.
        let file = fs::File::options()
            .write(true)
            .open(dir.0.join("touched.txt"))
            .unwrap();
        file.set_modified(std::time::SystemTime::UNIX_EPOCH)
            .unwrap();
        drop(file);
        let index = dir.0.join(".git/index");
        let before = fs::read(&index).unwrap();

        assert_eq!(listed(&dir.0), [""; 0]);
        assert!(
            fs::read(&index).unwrap() == before,
            "the index was rewritten"
        );
    }

    #[test]
    fn a_changed_file_carries_the_content_at_the_merge_base_and_the_hunks() {
        let dir = branched(&["a.txt"]);
        write(&dir.0, "a.txt", "mine\n");
        commit_all(&dir.0);
        run(&dir.0, &["checkout", "-q", "main"]);
        write(&dir.0, "a.txt", "main moved on\n");
        commit_all(&dir.0);
        run(&dir.0, &["checkout", "-q", "work"]);

        assert_eq!(
            diff_of(&dir.0, "a.txt"),
            text_diff(
                "content of a.txt\n",
                "@@ -1 +1 @@\n-content of a.txt\n+mine\n"
            )
        );
    }

    #[test]
    fn a_renamed_file_carries_the_content_of_its_old_path() {
        let dir = branched(&["old.txt"]);
        run(&dir.0, &["mv", "old.txt", "new.txt"]);
        write(&dir.0, "new.txt", "content of old.txt\nmore\n");

        assert_eq!(
            diff_of(&dir.0, "new.txt"),
            text_diff(
                "content of old.txt\n",
                "@@ -1 +1,2 @@\n content of old.txt\n+more\n"
            )
        );
    }

    #[test]
    fn a_file_git_does_not_track_yet_adds_every_line() {
        let dir = branched(&[]);
        write(&dir.0, "fresh.txt", "one\ntwo");
        write(&dir.0, "empty.txt", "");

        assert_eq!(
            [diff_of(&dir.0, "fresh.txt"), diff_of(&dir.0, "empty.txt")],
            [
                text_diff(
                    "",
                    "@@ -0,0 +1,2 @@\n+one\n+two\n\\ No newline at end of file\n"
                ),
                text_diff("", "")
            ]
        );
    }

    #[test]
    fn a_binary_file_carries_no_content() {
        let dir = branched(&["tracked.bin"]);
        write(&dir.0, "tracked.bin", "bin\0ary");
        write(&dir.0, "untracked.bin", "bin\0ary");

        assert_eq!(
            [
                diff_of(&dir.0, "tracked.bin"),
                diff_of(&dir.0, "untracked.bin")
            ],
            [None, None]
        );
    }

    #[test]
    fn line_endings_changed_by_git_are_not_a_change() {
        let dir = branched(&["a.txt"]);
        run(&dir.0, &["config", "core.autocrlf", "true"]);
        write(&dir.0, "a.txt", "content of a.txt\r\n");

        assert_eq!(listed(&dir.0), [""; 0]);
    }

    #[test]
    fn a_file_that_changed_type_is_one_file() {
        let dir = branched(&["a.txt"]);
        // A symbolic link written straight into the index: a real one needs rights on Windows.
        run(&dir.0, &["config", "core.symlinks", "false"]);
        write(&dir.0, "a.txt", "target");
        let id = read(&dir.0, &["hash-object", "-w", "a.txt"]).unwrap();
        let link = format!("120000,{},a.txt", id.trim_end());
        run(&dir.0, &["update-index", "--cacheinfo", &link]);

        assert_eq!(listed(&dir.0), ["Changed a.txt"]);
        assert_eq!(
            diff_of(&dir.0, "a.txt"),
            text_diff(
                "content of a.txt\n",
                "@@ -1 +0,0 @@\n-content of a.txt\n@@ -0,0 +1 @@\n+target\n\\ No newline at end of file\n"
            )
        );
    }

    #[test]
    fn the_hunks_do_not_depend_on_the_settings_of_the_user() {
        let dir = repository("main");
        write(
            &dir.0,
            "a.txt",
            "1\n2\n\n4\n5\n6\n7\n8\n9\n10\n11\n12\n13\n",
        );
        commit_all(&dir.0);
        run(&dir.0, &["checkout", "-q", "-b", "work"]);
        write(
            &dir.0,
            "a.txt",
            "1\ntwo\n\n4\n5\n6\n7\n8\n9\n10\n11\ntwelve\n13\n",
        );
        for setting in [
            ["diff.context", "1"],
            ["diff.interHunkContext", "20"],
            ["diff.suppressBlankEmpty", "true"],
            ["color.diff", "always"],
        ] {
            run(&dir.0, &["config", setting[0], setting[1]]);
        }

        assert_eq!(
            diff_of(&dir.0, "a.txt").unwrap().patch,
            "@@ -1,5 +1,5 @@\n 1\n-2\n+two\n \n 4\n 5\n@@ -9,5 +9,5 @@\n 9\n 10\n 11\n-12\n+twelve\n 13\n"
        );
    }

    #[test]
    fn a_submodule_shows_the_commit_it_points_to() {
        let dir = repository("main");
        let first = read(&dir.0, &["rev-parse", "HEAD"]).unwrap();
        let point_to = |id: &str| {
            let link = format!("160000,{},sub", id.trim_end());
            run(&dir.0, &["update-index", "--add", "--cacheinfo", &link]);
        };
        // An empty folder is a submodule nobody filled in.
        fs::create_dir(dir.0.join("sub")).unwrap();
        point_to(&first);
        commit(&dir.0);
        run(&dir.0, &["checkout", "-q", "-b", "work"]);
        let second = read(&dir.0, &["rev-parse", "HEAD"]).unwrap();
        point_to(&second);

        assert_eq!(
            diff_of(&dir.0, "sub").unwrap().old,
            format!("Subproject commit {first}")
        );
    }

    #[test]
    fn a_binary_file_is_only_read_at_the_start() {
        struct Rest;
        impl Read for Rest {
            fn read(&mut self, _: &mut [u8]) -> std::io::Result<usize> {
                Err(std::io::Error::other("read past the start"))
            }
        }
        let file = (&[0u8; 8000][..]).chain(Rest);

        assert_eq!(read_text(file).map_err(|e| e.to_string()), Ok(None));
    }

    #[test]
    fn an_untracked_file_that_cannot_be_read_does_not_stop_the_others() {
        use std::os::windows::fs::OpenOptionsExt;
        let dir = branched(&[]);
        write(&dir.0, "held.log", "x\n");
        write(&dir.0, "other.txt", "y\n");
        // As another program that shares it with no one would.
        let _held = fs::OpenOptions::new()
            .read(true)
            .share_mode(0)
            .open(dir.0.join("held.log"))
            .unwrap();

        assert_eq!(listed(&dir.0), ["New held.log", "New other.txt"]);
        let files = open_repository(&dir.0).unwrap().files;
        assert!(files[0].unreadable && files[0].diff.is_none());
        assert!(!files[1].unreadable && files[1].diff.is_some());
    }

    #[test]
    fn says_which_files_git_does_not_track_yet() {
        let dir = branched(&["kept.txt"]);
        write(&dir.0, "committed.txt", "a\n");
        commit_all(&dir.0);
        write(&dir.0, "staged.txt", "b\n");
        run(&dir.0, &["add", "staged.txt"]);
        // Out of the index and still on disk: a change to what Git tracked, not a new file.
        run(&dir.0, &["rm", "-q", "--cached", "kept.txt"]);
        write(&dir.0, "new.txt", "c\n");
        write(&dir.0, ".impeccable/state.json", "{}\n");

        let untracked: Vec<String> = open_repository(&dir.0)
            .unwrap()
            .files
            .into_iter()
            .filter(|file| file.untracked)
            .map(|file| file.path)
            .collect();

        assert_eq!(untracked, [".impeccable/state.json", "new.txt"]);
    }

    #[test]
    fn the_repository_says_which_branch_it_is_compared_with() {
        let compared = |folder: &Path| open_repository(folder).unwrap().main;
        let dir = branched(&[]);
        assert_eq!(compared(&dir.0), "main");

        run(&dir.0, &["update-ref", "refs/remotes/origin/trunk", "main"]);
        let head = "refs/remotes/origin/HEAD";
        run(&dir.0, &["symbolic-ref", head, "refs/remotes/origin/trunk"]);
        assert_eq!(compared(&dir.0), "origin/trunk");
    }

    #[test]
    fn a_binary_file_only_moved_or_with_its_mode_changed_carries_no_content() {
        let dir = repository("main");
        for (name, content) in [
            ("moved.bin", "bin\0ary"),
            ("mode.bin", "bin\0mode"),
            ("changed.bin", "bin\0old"),
            ("moved.txt", "moved\n"),
            ("mode.txt", "mode\n"),
            ("z.txt", "old\n"),
        ] {
            write(&dir.0, name, content);
        }
        commit_all(&dir.0);
        run(&dir.0, &["checkout", "-q", "-b", "work"]);
        run(&dir.0, &["mv", "moved.bin", "renamed.bin"]);
        run(&dir.0, &["mv", "moved.txt", "renamed.txt"]);
        run(
            &dir.0,
            &["update-index", "--chmod=+x", "mode.bin", "mode.txt"],
        );
        write(&dir.0, "changed.bin", "bin\0new");
        write(&dir.0, "z.txt", "new\n");

        assert_eq!(
            [
                diff_of(&dir.0, "renamed.bin"),
                diff_of(&dir.0, "mode.bin"),
                diff_of(&dir.0, "renamed.txt"),
                diff_of(&dir.0, "mode.txt"),
                // Its own old content, not that of the binary listed before it.
                diff_of(&dir.0, "z.txt"),
            ],
            [
                None,
                None,
                text_diff("moved\n", ""),
                text_diff("mode\n", ""),
                text_diff("old\n", "@@ -1 +1 @@\n-old\n+new\n"),
            ]
        );
    }

    #[test]
    fn the_plan_the_agent_wrote_is_read_with_the_repository() {
        use std::os::windows::fs::OpenOptionsExt;
        let plan = |folder: &Path| {
            let opened = open_repository(folder).unwrap();
            (opened.plan, opened.plan_unreadable)
        };
        let dir = branched(&[]);
        assert_eq!(plan(&dir.0), (None, false));

        write(&dir.0, ".crivo/revisao.md", "the plan\n");
        assert_eq!(plan(&dir.0), (Some("the plan\n".to_string()), false));

        let _held = fs::OpenOptions::new()
            .read(true)
            .share_mode(0)
            .open(dir.0.join(".crivo/revisao.md"))
            .unwrap();
        // The repository still opens.
        write(&dir.0, ".crivo/.gitignore", "*\n");
        assert_eq!(plan(&dir.0), (None, true));
    }

    #[test]
    fn each_file_carries_the_version_of_its_content() {
        // The ids Git gives to "one\n" and "two\n".
        const ONE: &str = "5626abf0f72e58d7a153368ba57db4c673c0e171";
        const TWO: &str = "f719efd430d52bcfc8566a43b2eb655688d38871";
        let dir = branched(&["changed.txt", "gone.txt"]);
        let versions = || {
            open_repository(&dir.0)
                .unwrap()
                .files
                .into_iter()
                .map(|file| (file.path, file.version))
                .collect::<BTreeMap<_, _>>()
        };
        write(&dir.0, "changed.txt", "one\n");
        fs::remove_file(dir.0.join("gone.txt")).unwrap();
        write(&dir.0, "new dir/é.txt", "two\n");
        write(&dir.0, "image.bin", "a\0b");

        let before = versions();
        assert_eq!(before["changed.txt"], ONE);
        assert_eq!(before["new dir/é.txt"], TWO);
        assert_eq!(before["gone.txt"], "deleted");

        // A binary file is told apart too, though its content is never loaded.
        write(&dir.0, "image.bin", "a\0c");
        assert_ne!(versions()["image.bin"], before["image.bin"]);

        // Committing changes no content.
        write(&dir.0, "image.bin", "a\0b");
        commit_all(&dir.0);
        assert_eq!(versions(), before);
    }

    #[test]
    fn a_held_file_with_nothing_to_commit_opens_with_its_diff() {
        use std::os::windows::fs::OpenOptionsExt;
        let dir = branched(&["a.txt", "b.txt"]);
        write(&dir.0, "a.txt", "one\n");
        write(&dir.0, "b.txt", "two\n");
        // Older than the index, or Git would read the file again to be sure of it.
        fs::File::options()
            .write(true)
            .open(dir.0.join("a.txt"))
            .unwrap()
            .set_modified(std::time::SystemTime::now() - std::time::Duration::from_secs(3600))
            .unwrap();
        commit_all(&dir.0);
        let _held = fs::OpenOptions::new()
            .read(true)
            .share_mode(0)
            .open(dir.0.join("a.txt"))
            .unwrap();

        let files = open_repository(&dir.0).unwrap().files;

        assert_eq!(
            files[0].diff,
            text_diff(
                "content of a.txt\n",
                "@@ -1 +1 @@\n-content of a.txt\n+one\n"
            )
        );
        assert!(!files[0].unreadable);
        // The ids Git gives to "one\n" and "two\n": marks kept against them stay.
        assert_eq!(files[0].version, "5626abf0f72e58d7a153368ba57db4c673c0e171");
        assert_eq!(files[1].version, "f719efd430d52bcfc8566a43b2eb655688d38871");
    }

    #[test]
    fn committing_a_file_git_keeps_with_crlf_does_not_change_its_version() {
        let dir = branched(&[]);
        run(&dir.0, &["config", "core.autocrlf", "false"]);
        write(&dir.0, "a.txt", "one\r\n");
        commit_all(&dir.0);
        // Git for Windows' default, on a repository that already holds CRLF.
        run(&dir.0, &["config", "core.autocrlf", "true"]);
        write(&dir.0, "a.txt", "two\r\n");
        let version = || open_repository(&dir.0).unwrap().files[0].version.clone();

        let before = version();
        commit_all(&dir.0);
        assert_eq!(version(), before);
    }

    /// What a check says about `folder` now.
    fn state(folder: &Path) -> State {
        super::state(folder).unwrap()
    }

    /// What the app keeps to compare with: the state it was given when it opened `folder`.
    fn state_at_open(folder: &Path) -> State {
        open_repository(folder).unwrap().state
    }

    #[test]
    fn an_untouched_repository_keeps_its_state_and_a_commit_changes_it() {
        let dir = branched(&["a.txt"]);
        let opened = state_at_open(&dir.0);
        assert_eq!(state(&dir.0), opened);

        commit(&dir.0);
        assert_ne!(state(&dir.0), opened);
    }

    #[test]
    fn what_git_does_not_track_is_told_apart_in_the_state() {
        let dir = branched(&["a.txt"]);
        write(&dir.0, "new.log", "1\n");
        let opened = state_at_open(&dir.0);
        write(&dir.0, "new.log", "22\n");

        let now = state(&dir.0);
        assert_eq!(now.tracked, opened.tracked);
        assert_ne!(now.untracked, opened.untracked);
        assert_eq!(now.untracked[0].path, "new.log");
    }

    #[test]
    fn a_new_file_changes_the_state() {
        let dir = branched(&["a.txt"]);
        let opened = state_at_open(&dir.0);

        write(&dir.0, "new.txt", "new\n");
        assert_ne!(state(&dir.0), opened);
    }

    #[test]
    fn editing_a_file_that_was_already_changed_changes_the_state() {
        let dir = branched(&["a.txt"]);
        write(&dir.0, "a.txt", "one edit\n");
        write(&dir.0, "new.txt", "new\n");
        let opened = state_at_open(&dir.0);

        // `git status` says the same before and after each of these.
        write(&dir.0, "a.txt", "another edit\n");
        let after_tracked = state(&dir.0);
        assert_ne!(after_tracked, opened);

        write(&dir.0, "new.txt", "new, then edited\n");
        assert_ne!(state(&dir.0), after_tracked);
    }

    #[test]
    fn what_lands_on_the_main_branch_later_does_not_change_the_state() {
        let dir = branched(&["a.txt"]);
        write(&dir.0, "a.txt", "edited\n");
        let opened = state_at_open(&dir.0);

        // In another work tree, so that nothing here is touched.
        let other = TempDir::new();
        let path = other.0.to_str().unwrap();
        run(&dir.0, &["worktree", "add", "-q", path, "main"]);
        write(&other.0, "landed.txt", "on main\n");
        commit_all(&other.0);

        assert_eq!(state(&dir.0), opened);
    }

    #[test]
    fn a_new_merge_base_changes_the_state() {
        let dir = branched(&["a.txt"]);
        write(&dir.0, "a.txt", "edited\n");
        commit_all(&dir.0);
        let opened = state_at_open(&dir.0);

        // As after the branch is merged: nothing moves but the main branch.
        run(&dir.0, &["branch", "-q", "-f", "main", "work"]);
        assert_ne!(state(&dir.0), opened);
    }

    #[test]
    fn writing_the_plan_changes_the_state() {
        let dir = branched(&["a.txt"]);
        // Kept out of Git, so Git says nothing about it.
        write(&dir.0, ".crivo/.gitignore", "*\n");
        let opened = state_at_open(&dir.0);

        write(&dir.0, ".crivo/revisao.md", "the plan\n");
        let written = state(&dir.0);
        assert_ne!(written, opened);

        write(&dir.0, ".crivo/revisao.md", "another\n");
        assert_ne!(state(&dir.0), written);
    }

    #[test]
    fn switching_branch_changes_the_state() {
        let dir = branched(&["a.txt"]);
        let opened = state_at_open(&dir.0);

        // Same commit, same files: only the name differs.
        run(&dir.0, &["checkout", "-q", "-b", "other"]);
        assert_ne!(state(&dir.0), opened);
    }

    #[test]
    fn checking_the_state_does_not_rewrite_the_index() {
        let dir = branched(&["a.txt"]);
        // Same content, another date: `git diff` would rewrite the index to record it.
        fs::File::options()
            .write(true)
            .open(dir.0.join("a.txt"))
            .unwrap()
            .set_modified(std::time::SystemTime::UNIX_EPOCH)
            .unwrap();
        let index = dir.0.join(".git/index");
        let before = fs::read(&index).unwrap();

        state(&dir.0);
        assert_eq!(fs::read(&index).unwrap(), before);
    }

    #[test]
    fn a_branch_the_app_cannot_show_still_changes_the_state() {
        let dir = branched(&["a.txt"]);
        let opened = state_at_open(&dir.0);

        // No history in common with "main": opening fails, and Refresh has to be there to say so.
        run(&dir.0, &["checkout", "-q", "--orphan", "alone"]);
        commit(&dir.0);
        assert_ne!(state(&dir.0), opened);
    }

    fn search_in(folder: &Path, text: &str) -> Search {
        search(folder, text).unwrap()
    }

    /// What a search of `folder` shows, one "path:line text" per hit.
    fn found(folder: &Path, text: &str) -> Vec<String> {
        search_in(folder, text)
            .hits
            .iter()
            .map(|hit| format!("{}:{} {}", hit.path, hit.line, hit.text))
            .collect()
    }

    #[test]
    fn a_search_reads_unchanged_and_new_files_but_not_ignored_ones() {
        let dir = branched(&["kept.txt"]);
        write(&dir.0, "new.txt", "a needle here\n");
        write(&dir.0, ".gitignore", "hidden.txt\n");
        write(&dir.0, "hidden.txt", "a needle too\n");

        assert_eq!(
            found(&dir.0, "content of kept"),
            ["kept.txt:1 content of kept.txt"]
        );
        assert_eq!(found(&dir.0, "needle"), ["new.txt:1 a needle here"]);
    }

    #[test]
    fn a_search_ignores_case_and_keeps_names_with_accents_and_spaces() {
        let dir = branched(&[]);
        write(&dir.0, "uma pasta/são três.txt", "ÁGUA fria\n");

        assert_eq!(
            found(&dir.0, "água FRIA"),
            ["uma pasta/são três.txt:1 ÁGUA fria"]
        );
    }

    #[test]
    fn a_search_takes_the_text_as_it_is() {
        let dir = branched(&[]);
        write(&dir.0, "a.txt", "git log -x\ncall[a.b]*\ncall axb\n");

        assert_eq!(found(&dir.0, "-x"), ["a.txt:1 git log -x"]);
        assert_eq!(found(&dir.0, "a.b]*"), ["a.txt:2 call[a.b]*"]);
        // Nothing typed, and nothing there.
        assert_eq!(found(&dir.0, ""), [""; 0]);
        assert_eq!(found(&dir.0, "absent"), [""; 0]);
    }

    #[test]
    fn a_search_stops_at_a_thousand_results_and_says_there_are_more() {
        let dir = branched(&[]);
        write(&dir.0, "a.txt", &"needle\n".repeat(1000));
        let all = search_in(&dir.0, "needle");
        assert_eq!((all.hits.len(), all.more), (1000, false));

        write(&dir.0, "b.txt", &"needle\n".repeat(50_000));
        let cut = search_in(&dir.0, "needle");
        assert_eq!((cut.hits.len(), cut.more), (1000, true));
    }

    #[test]
    fn a_hit_far_into_a_huge_line_comes_with_only_what_is_around_it() {
        let dir = branched(&[]);
        let line = format!("{}needle{}", "é".repeat(100_000), "b".repeat(100_000));
        write(&dir.0, "min.js", &line);
        write(&dir.0, "a.bin", "needle\0");

        let hits = search_in(&dir.0, "needle").hits;
        assert_eq!(hits.len(), 1, "the binary file is left out");
        assert!(hits[0].text.contains("needle"));
        assert!(hits[0].text.len() <= 240, "{}", hits[0].text.len());
    }

    #[test]
    fn a_search_is_not_held_by_more_warnings_than_a_pipe_takes() {
        let dir = branched(&[]);
        write(&dir.0, "a.txt", "a needle here\n");
        // Git complains about each of these lines, some 180 KB in all, before it gives a hit.
        let bad: String = (0..3000)
            .map(|i| format!("*.txt !!bad{i} -=x{i}\n"))
            .collect();
        write(&dir.0, ".gitattributes", &bad);

        // On another thread: a search that waits for ever must fail the test, not hang it.
        let (send, receive) = std::sync::mpsc::channel();
        let folder = dir.0.clone();
        std::thread::spawn(move || send.send(found(&folder, "needle")));
        assert_eq!(
            receive.recv_timeout(std::time::Duration::from_secs(10)),
            Ok(vec!["a.txt:1 a needle here".to_string()])
        );
    }

    #[test]
    fn a_file_of_the_repository_is_read_and_a_binary_one_has_no_text() {
        let dir = branched(&[]);
        write(&dir.0, "uma pasta/são três.txt", "one\r\ntwo\n");
        write(&dir.0, "a.bin", "a\0b");

        assert_eq!(
            read_file(&dir.0, "uma pasta/são três.txt"),
            Ok(Some("one\r\ntwo\n".into()))
        );
        assert_eq!(read_file(&dir.0, "a.bin"), Ok(None));
    }

    #[test]
    fn nothing_outside_the_repository_is_read() {
        let outside = TempDir::new();
        write(&outside.0, "secret.txt", "secret\n");
        let dir = branched(&[]);
        let absolute = outside.0.join("secret.txt");
        let name = outside.0.file_name().unwrap().to_str().unwrap();
        // A junction needs no privileges, unlike a symbolic link.
        let status = std::process::Command::new("cmd")
            .args(["/c", "mklink", "/J", "door"])
            .arg(&outside.0)
            .current_dir(&dir.0)
            .output()
            .unwrap()
            .status;
        assert!(status.success());

        for path in [
            format!("../{name}/secret.txt"),
            absolute.to_str().unwrap().to_string(),
            "door/secret.txt".to_string(),
        ] {
            let read = read_file(&dir.0, &path);
            assert!(read.is_err(), "{path}: {read:?}");
        }
        // Only the junction: removing the folder must not reach through it.
        fs::remove_dir(dir.0.join("door")).unwrap();
    }

    /// The files a request changed, when what it did is `act`.
    fn since(folder: &Path, act: impl FnOnce()) -> Vec<String> {
        let before = snapshot(folder).unwrap();
        act();
        let changed = changed_since(folder, &before).unwrap().files;
        changed.into_iter().map(|file| file.path).collect()
    }

    #[test]
    fn what_a_request_edits_adds_and_deletes_is_its_change() {
        let dir = branched(&["a.txt", "b.txt", "c.txt"]);
        let changed = since(&dir.0, || {
            write(&dir.0, "a.txt", "another\n");
            write(&dir.0, "new file.txt", "new\n");
            fs::remove_file(dir.0.join("b.txt")).unwrap();
        });
        assert_eq!(changed, ["a.txt", "b.txt", "new file.txt"]);
    }

    #[test]
    fn what_was_already_changed_when_the_request_began_is_not_its_change() {
        let dir = branched(&["a.txt", "b.txt"]);
        write(&dir.0, "committed.txt", "on the branch\n");
        commit_all(&dir.0);
        write(&dir.0, "a.txt", "edited before\n");
        write(&dir.0, "new.txt", "new before\n");
        fs::remove_file(dir.0.join("b.txt")).unwrap();
        // Nothing done: a question. Committing what was there is no change of the files either.
        assert_eq!(since(&dir.0, || {}), [""; 0]);
        assert_eq!(since(&dir.0, || commit_all(&dir.0)), [""; 0]);
        // Edited again, it is the request's.
        assert_eq!(
            since(&dir.0, || write(&dir.0, "a.txt", "again\n")),
            ["a.txt"]
        );
    }

    #[test]
    fn going_to_another_branch_changes_none_of_its_files() {
        let dir = branched(&["a.txt"]);
        write(&dir.0, "theirs.txt", "on the other branch\n");
        write(&dir.0, "a.txt", "theirs too\n");
        commit_all(&dir.0);
        run(&dir.0, &["checkout", "-q", "main"]);

        assert_eq!(
            since(&dir.0, || run(&dir.0, &["checkout", "-q", "work"])),
            [""; 0]
        );
        // What is done on it after going there is the request's.
        run(&dir.0, &["checkout", "-q", "main"]);
        let changed = since(&dir.0, || {
            run(&dir.0, &["checkout", "-q", "work"]);
            write(&dir.0, "a.txt", "mine\n");
            write(&dir.0, "new.txt", "mine\n");
        });
        assert_eq!(changed, ["a.txt", "new.txt"]);
    }

    #[test]
    fn what_is_committed_during_a_request_is_its_change_also_on_a_branch_of_its_own() {
        let dir = branched(&["a.txt"]);
        let changed = since(&dir.0, || {
            run(&dir.0, &["checkout", "-q", "-b", "feat/new"]);
            write(&dir.0, "a.txt", "mine\n");
            write(&dir.0, "new.txt", "mine\n");
            commit_all(&dir.0);
        });
        assert_eq!(changed, ["a.txt", "new.txt"]);
    }

    #[test]
    fn a_file_taken_out_of_the_index_is_still_one_git_tracked() {
        let dir = branched(&["kept.txt"]);
        let before = snapshot(&dir.0).unwrap();
        run(&dir.0, &["rm", "-q", "--cached", "kept.txt"]);

        let changed: Vec<(String, bool)> = changed_since(&dir.0, &before)
            .unwrap()
            .files
            .into_iter()
            .map(|file| (file.path, file.untracked))
            .collect();
        assert_eq!(changed, [("kept.txt".to_string(), false)]);
    }

    #[test]
    fn a_plan_that_cannot_be_read_is_not_a_missing_one_after_a_request() {
        use std::os::windows::fs::OpenOptionsExt;
        let dir = branched(&[]);
        write(&dir.0, ".crivo/.gitignore", "*\n");
        write(&dir.0, ".crivo/revisao.md", "the plan\n");
        let before = snapshot(&dir.0).unwrap();
        let _held = fs::OpenOptions::new()
            .read(true)
            .share_mode(0)
            .open(dir.0.join(".crivo/revisao.md"))
            .unwrap();

        assert!(changed_since(&dir.0, &before).unwrap().plan_unreadable);
    }

    #[test]
    fn a_folder_with_a_file_git_tracks_cannot_be_ignored() {
        let dir = branched(&["src/kept.ts", "gone/old.ts"]);
        write(&dir.0, "src/new.ts", "new\n");
        write(&dir.0, "src/out/a.json", "{}\n");
        write(&dir.0, "gone/new.ts", "new\n");
        run(&dir.0, &["rm", "-q", "gone/old.ts"]);

        let folders: Vec<(String, Vec<String>)> = open_repository(&dir.0)
            .unwrap()
            .files
            .into_iter()
            .filter(|file| file.untracked)
            .map(|file| (file.path, file.folders))
            .collect();
        // "gone/" still holds what Git tracked there: its removal.
        assert_eq!(
            folders,
            [
                ("gone/new.ts".to_string(), vec![]),
                ("src/new.ts".to_string(), vec![]),
                ("src/out/a.json".to_string(), vec!["src/out/".to_string()]),
            ]
        );
    }

    #[test]
    fn a_folder_renamed_only_in_case_still_holds_what_git_tracks() {
        let dir = branched(&["src/kept.ts"]);
        std::fs::rename(dir.0.join("src"), dir.0.join("Src")).unwrap();
        write(&dir.0, "Src/other.ts", "new\n");

        let files = open_repository(&dir.0).unwrap().files;
        let other = files
            .iter()
            .find(|file| file.path == "Src/other.ts")
            .unwrap();
        assert_eq!(other.folders, Vec::<String>::new());
    }

    #[test]
    fn a_folder_without_git_has_no_snapshot() {
        let dir = TempDir::new();
        write(&dir.0, "a.txt", "text\n");
        assert!(matches!(snapshot(&dir.0), Err(OpenError::NotARepository)));
    }

    /// A repository whose own settings give Git a program to run, `key` being the setting, and the
    /// file that the program leaves behind if it runs. A clone brings none; a copied folder does.
    fn with_program(key: &str) -> (TempDir, PathBuf) {
        let dir = repository("main");
        fs::write(dir.0.join("a.txt"), "one\n").unwrap();
        run(&dir.0, &["add", "a.txt"]);
        commit(&dir.0);
        fs::write(
            dir.0.join(".git/probe.sh"),
            "#!/bin/sh\necho ran >> .git/ran\ncat\n",
        )
        .unwrap();
        run(&dir.0, &["config", key, "sh .git/probe.sh"]);
        fs::write(dir.0.join(".git/info/attributes"), "* filter=probe\n").unwrap();
        fs::write(dir.0.join("a.txt"), "one\ntwo\n").unwrap();
        let ran = dir.0.join(".git/ran");
        (dir, ran)
    }

    #[test]
    fn reading_a_repository_never_runs_its_fsmonitor() {
        let (dir, ran) = with_program("core.fsmonitor");

        open_repository(&dir.0).unwrap();
        state(&dir.0);

        assert!(!ran.exists());
    }

    #[test]
    fn a_repository_with_filters_of_its_own_is_read_only_once_trusted() {
        let (dir, ran) = with_program("filter.probe.clean");

        let asked = match open_repository(&dir.0) {
            Err(OpenError::OwnPrograms(asked)) => asked,
            other => panic!("{other:?}"),
        };
        assert!(
            asked.contains("filter.probe.clean sh .git/probe.sh"),
            "{asked}"
        );
        assert!(super::state(&dir.0).is_err());
        assert!(!ran.exists());

        trust(asked);
        open_repository(&dir.0).unwrap();
        assert!(ran.exists());

        // Another program is another question.
        run(
            &dir.0,
            &["config", "filter.probe.clean", "sh .git/probe.sh again"],
        );
        assert!(matches!(
            open_repository(&dir.0),
            Err(OpenError::OwnPrograms(_))
        ));
    }

    #[test]
    fn a_submodule_is_compared_without_being_looked_into() {
        let (inside, _) = with_program("filter.probe.clean");
        fs::write(inside.0.join("a.txt"), "uno\n").unwrap();
        let dir = repository("main");
        fs::rename(&inside.0, dir.0.join("mod")).unwrap();
        run(&dir.0, &["add", "mod"]);
        commit(&dir.0);
        // The repository's own wish does not count.
        run(&dir.0, &["config", "submodule.mod.ignore", "none"]);
        run(&dir.0, &["checkout", "-q", "-b", "work"]);
        let ran = dir.0.join("mod/.git/ran");

        assert!(open_repository(&dir.0).unwrap().files.is_empty());
        let before = snapshot(&dir.0).unwrap();
        state(&dir.0);
        assert!(!ran.exists());

        // From another branch, what a request changed also takes what that branch had committed.
        let head = |branch: &str| run(&dir.0, &["symbolic-ref", "HEAD", branch]);
        head("refs/heads/main");
        let elsewhere = snapshot(&dir.0).unwrap();
        head("refs/heads/work");
        changed_since(&dir.0, &elsewhere).unwrap();
        assert!(!ran.exists());

        // A new commit in there is still a change.
        commit(&dir.0.join("mod"));
        let changed = open_repository(&dir.0).unwrap().files;
        assert_eq!(changed[0].path, "mod");
        assert_eq!(changed_since(&dir.0, &before).unwrap().files.len(), 1);
    }

    #[test]
    fn reading_a_repository_never_fetches_what_is_missing() {
        let dir = repository("main");
        fs::write(dir.0.join("a.txt"), "one\n").unwrap();
        run(&dir.0, &["add", "a.txt"]);
        commit(&dir.0);
        let blob = text(&git(&dir.0, &["rev-parse", "HEAD:a.txt"]).unwrap().stdout);
        let (folder, name) = blob.split_at(2);
        fs::remove_file(dir.0.join(".git/objects").join(folder).join(name)).unwrap();
        // A partial clone whose missing objects come from a program.
        fs::write(
            dir.0.join(".git/probe.sh"),
            "#!/bin/sh\necho ran >> .git/ran\n",
        )
        .unwrap();
        for (key, value) in [
            ("core.repositoryformatversion", "1"),
            ("extensions.partialclone", "origin"),
            ("remote.origin.promisor", "true"),
            ("remote.origin.url", "ext::sh .git/probe.sh"),
            ("protocol.ext.allow", "always"),
        ] {
            run(&dir.0, &["config", key, value]);
        }
        fs::write(dir.0.join("a.txt"), "one\ntwo\n").unwrap();

        // What a clone that downloads on demand meets too: it says how to download them.
        let error = open_repository(&dir.0).unwrap_err().to_string();
        assert!(error.contains("git diff --stat main..."), "{error}");
        assert!(!dir.0.join(".git/ran").exists());
    }

    #[test]
    fn reading_a_repository_never_runs_a_hook_from_its_settings() {
        let dir = repository("main");
        fs::write(dir.0.join("a.txt"), "one\n").unwrap();
        run(&dir.0, &["add", "a.txt"]);
        commit(&dir.0);
        fs::write(
            dir.0.join(".git/probe.sh"),
            "#!/bin/sh\necho ran >> .git/ran\n",
        )
        .unwrap();
        run(
            &dir.0,
            &["config", "hook.probe.command", "sh .git/probe.sh"],
        );
        run(&dir.0, &["config", "hook.probe.event", "post-index-change"]);
        // Written again as it was: reading has the index to refresh, which is when the hook runs.
        std::thread::sleep(std::time::Duration::from_millis(1100));
        fs::write(dir.0.join("a.txt"), "one\n").unwrap();

        let asked = match open_repository(&dir.0) {
            Err(OpenError::OwnPrograms(asked)) => asked,
            other => panic!("{other:?}"),
        };
        trust(asked);
        open_repository(&dir.0).unwrap();

        // Said yes to or not, a hook stays off.
        assert!(!dir.0.join(".git/ran").exists());
    }

    #[test]
    fn a_program_the_lfs_filter_would_run_is_asked_about() {
        // The filter is in the person's settings; which programs it chains, in the repository's.
        let (dir, ran) = with_program("lfs.extension.probe.clean");
        run(&dir.0, &["config", "lfs.extension.probe.smudge", "cat"]);
        run(&dir.0, &["config", "lfs.extension.probe.priority", "0"]);
        // git-lfs takes its settings whatever their case.
        run(&dir.0, &["config", "lfs.Extension.other.clean", "other"]);
        fs::write(dir.0.join(".git/info/attributes"), "* filter=lfs\n").unwrap();

        match open_repository(&dir.0) {
            Err(OpenError::OwnPrograms(asked)) => {
                assert!(asked.contains("lfs.extension.probe.clean sh"), "{asked}");
                assert!(asked.contains("lfs.Extension.other.clean other"), "{asked}");
            }
            other => panic!("{other:?}"),
        }
        assert!(!ran.exists());
    }

    #[test]
    fn a_program_written_over_two_lines_is_shown_and_asked_about() {
        let (dir, ran) = with_program("filter.probe.clean");
        let set = |program: &str| run(&dir.0, &["config", "filter.probe.clean", program]);
        set("\nsh .git/probe.sh first");

        let asked = match open_repository(&dir.0) {
            Err(OpenError::OwnPrograms(asked)) => asked,
            other => panic!("{other:?}"),
        };
        assert!(
            asked.contains(r"filter.probe.clean \nsh .git/probe.sh first"),
            "{asked}"
        );
        assert!(!ran.exists());

        trust(asked);
        set("\nsh .git/probe.sh second");
        assert!(matches!(
            open_repository(&dir.0),
            Err(OpenError::OwnPrograms(_))
        ));
    }

    #[test]
    fn a_submodule_with_an_empty_git_folder_does_not_loop() {
        let dir = repository("main");
        let head = text(&git(&dir.0, &["rev-parse", "HEAD"]).unwrap().stdout);
        let gitlink = format!("160000,{head},mod");
        run(&dir.0, &["update-index", "--add", "--cacheinfo", &gitlink]);
        fs::create_dir_all(dir.0.join("mod/.git")).unwrap();

        let (done, answered) = std::sync::mpsc::channel();
        let root = dir.0.clone();
        std::thread::spawn(move || done.send(open_repository(&root).is_ok()));

        assert!(
            answered
                .recv_timeout(std::time::Duration::from_secs(10))
                .is_ok()
        );
    }

    #[test]
    fn a_hook_named_after_its_event_is_asked_about() {
        let dir = repository("main");
        fs::write(dir.0.join("a.txt"), "one\n").unwrap();
        run(&dir.0, &["add", "a.txt"]);
        commit(&dir.0);
        fs::write(
            dir.0.join(".git/probe.sh"),
            "#!/bin/sh\necho ran >> .git/ran\n",
        )
        .unwrap();
        // A hook with the event's name takes over the setting that turns the event off.
        run(
            &dir.0,
            &["config", "hook.post-index-change.command", "true"],
        );
        run(
            &dir.0,
            &["config", "hook.probe.command", "sh .git/probe.sh"],
        );
        run(&dir.0, &["config", "hook.probe.event", "post-index-change"]);
        std::thread::sleep(std::time::Duration::from_millis(1100));
        fs::write(dir.0.join("a.txt"), "one\n").unwrap();

        match open_repository(&dir.0) {
            Err(OpenError::OwnPrograms(asked)) => {
                assert!(asked.contains("hook.probe.command sh"), "{asked}")
            }
            other => panic!("{other:?}"),
        }
        assert!(!dir.0.join(".git/ran").exists());
    }

    #[test]
    fn a_submodule_with_its_files_elsewhere_runs_nothing() {
        let dir = repository("main");
        let folder = |name: &str| dir.0.join(name);
        let adopt = |from: TempDir, to: &str| fs::rename(&from.0, folder(to)).unwrap();
        let link = |at: &Path, repository: &str, name: &str| {
            let head = read(&folder(repository), &["rev-parse", "HEAD"]).unwrap();
            let entry = format!("160000,{},{name}", head.trim_end());
            run(at, &["update-index", "--add", "--cacheinfo", &entry]);
            commit(at);
        };
        fs::create_dir(folder("other")).unwrap();
        adopt(with_program("filter.probe.clean").0, "other/inner");
        // The same size as what was committed: only the filter can tell Git it changed.
        fs::write(folder("other/inner/a.txt"), "uno\n").unwrap();
        adopt(repository("main"), "mod");
        link(&folder("mod"), "other/inner", "inner");
        link(&dir.0, "mod", "mod");
        let elsewhere = folder("other").to_string_lossy().into_owned();
        run(&folder("mod"), &["config", "core.worktree", &elsewhere]);

        open_repository(&dir.0).unwrap();

        assert!(!folder("other/inner/.git/ran").exists());
    }
}
