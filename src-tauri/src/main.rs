// Release builds must not open a console window.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod git;

use std::path::Path;

// `async` plus `spawn_blocking` keeps `git` off the interface thread.
#[tauri::command]
async fn open_repository(folder: String) -> Result<git::Repository, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let mut repository = git::read_repository(Path::new(&folder))?;
        let main = git::main_branch(&repository.root)?;
        repository.files = git::changed_files(&repository.root, &main)?;
        repository.main = main
            .trim_start_matches("refs/remotes/")
            .trim_start_matches("refs/heads/")
            .to_string();
        Ok(repository)
    })
    .await
    .map_err(|error| error.to_string())?
    .map_err(|error: git::OpenError| error.to_string())
}

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![open_repository])
        .run(tauri::generate_context!())
        .expect("error while running Crivo");
}
