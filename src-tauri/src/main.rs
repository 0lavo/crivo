// Release builds must not open a console window.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod git;
mod hooks;
mod terminal;

use std::io::ErrorKind;
use std::path::Path;

use tauri::Manager;

// `async` plus `spawn_blocking` keeps `git` off the interface thread.
#[tauri::command]
async fn open_repository(folder: String) -> Result<git::Repository, String> {
    tauri::async_runtime::spawn_blocking(move || {
        // Before reading: what changes meanwhile is then reported by the next check.
        let state = git::state(Path::new(&folder));
        let mut repository = git::read_repository(Path::new(&folder))?;
        let main = git::main_branch(&repository.root)?;
        repository.files = git::changed_files(&repository.root, &main)?;
        repository.main = main
            .trim_start_matches("refs/remotes/")
            .trim_start_matches("refs/heads/")
            .to_string();
        match std::fs::read(repository.root.join(".crivo/revisao.md")) {
            Ok(bytes) => repository.plan = Some(String::from_utf8_lossy(&bytes).into_owned()),
            Err(error) if error.kind() == ErrorKind::NotFound => {}
            // It is there and cannot be read: the diff is shown all the same.
            Err(_) => repository.plan_unreadable = true,
        }
        repository.state = state?;
        Ok(repository)
    })
    .await
    .map_err(|error| error.to_string())?
    .map_err(|error: git::OpenError| error.to_string())
}

/// Cheap enough to ask every few seconds.
#[tauri::command]
async fn repository_state(folder: String) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || git::state(Path::new(&folder)))
        .await
        .map_err(|error| error.to_string())?
        .map_err(|error| error.to_string())
}

/// Asked as a request to Claude begins, to tell at its end what it changed.
#[tauri::command]
async fn request_snapshot(folder: String) -> Result<git::Snapshot, String> {
    tauri::async_runtime::spawn_blocking(move || git::snapshot(Path::new(&folder)))
        .await
        .map_err(|error| error.to_string())?
        .map_err(|error| error.to_string())
}

#[tauri::command]
async fn request_changes(folder: String, before: git::Snapshot) -> Result<git::Changes, String> {
    tauri::async_runtime::spawn_blocking(move || git::changed_since(Path::new(&folder), &before))
        .await
        .map_err(|error| error.to_string())?
        .map_err(|error| error.to_string())
}

#[tauri::command]
async fn search(folder: String, text: String) -> Result<git::Search, String> {
    tauri::async_runtime::spawn_blocking(move || git::search(Path::new(&folder), &text))
        .await
        .map_err(|error| error.to_string())?
        .map_err(|error| error.to_string())
}

#[tauri::command]
async fn read_file(folder: String, path: String) -> Result<Option<String>, String> {
    tauri::async_runtime::spawn_blocking(move || git::read_file(Path::new(&folder), &path))
        .await
        .map_err(|error| error.to_string())?
}

/// Which of these folders are still there.
#[tauri::command]
async fn existing_folders(folders: Vec<String>) -> Vec<bool> {
    // Off the interface thread: a network drive can take seconds to answer.
    tauri::async_runtime::spawn_blocking(move || {
        folders.iter().map(|f| Path::new(f).is_dir()).collect()
    })
    .await
    .unwrap_or_default()
}

fn main() {
    terminal::let_ctrl_c_through();
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .manage(terminal::Terminal::default())
        // A page loaded again has no terminal to show the session in.
        .on_page_load(|webview, payload| {
            if payload.event() == tauri::webview::PageLoadEvent::Started {
                webview.state::<terminal::Terminal>().end();
            }
        })
        .invoke_handler(tauri::generate_handler![
            open_repository,
            repository_state,
            request_snapshot,
            request_changes,
            search,
            read_file,
            existing_folders,
            terminal::terminal_start,
            terminal::terminal_write,
            terminal::terminal_resize,
            terminal::terminal_stop,
            terminal::terminal_busy,
            terminal::installed_agents,
            terminal::hook_reply
        ])
        .build(tauri::generate_context!())
        .expect("error while running Crivo")
        .run(|app, event| {
            if let tauri::RunEvent::Exit = event {
                app.state::<terminal::Terminal>().quit();
            }
        });
}
