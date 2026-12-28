# Crivo

Read and understand the diffs of the code an agent writes, in a desktop app. Windows only for now.

Markdown files can be read formatted, with "Preview"; nothing in them runs or loads anything.

With [Claude Code](https://claude.com/claude-code) installed, it runs in a terminal beside the diffs. Without it, the diffs work the same. Its subagents and their reports show in a sidebar, told by Claude Code's hooks: they stay on your computer, and your settings are not touched.

## Setup

1. [Node.js](https://nodejs.org) 22.18 or later and [Git](https://git-scm.com/downloads/win).
2. [Build Tools for Visual Studio](https://visualstudio.microsoft.com/visual-cpp-build-tools/) with the "Desktop development with C++" workload (MSVC and the Windows SDK).
3. Rust: run `rustup-init.exe` from [rustup.rs](https://rustup.rs) with the default options (`stable-x86_64-pc-windows-msvc`). Open a new terminal and check with `cargo --version`.
4. [WebView2](https://developer.microsoft.com/microsoft-edge/webview2/): already part of Windows 11 and of an updated Windows 10.

## Commands

```sh
npm install           # once, and after dependencies change
npm run tauri dev     # run the app, reloading on changes
npm run check         # type check, tests and lint
npm run tauri build   # release build: src-tauri/target/release/crivo.exe
```

## Memory

`scripts/measure-memory.ps1` starts the release build, adds up the memory of the app and its WebView2 processes, and closes it. On a computer without the build tools, copy `crivo.exe` and the script over:

```powershell
powershell -ExecutionPolicy Bypass -File measure-memory.ps1 -Exe .\crivo.exe
```
