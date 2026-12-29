# Developing Crivo

Crivo is made with [Tauri](https://tauri.app), Rust and [Svelte](https://svelte.dev). Windows only.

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

## Release

The build of a release leaves your folders out of the executable and needs no Visual C++ runtime:

```powershell
$env:RUSTFLAGS = "--remap-path-prefix=$env:USERPROFILE=~ --remap-path-prefix=$PWD=crivo -C target-feature=+crt-static -C link-arg=/PDBALTPATH:crivo.pdb"
npm run tauri build
```

The `.zip` carries `crivo.exe`, `LICENSE` and `THIRD-PARTY-NOTICES.txt`, the licences of everything inside the executable.

## Memory

`scripts/measure-memory.ps1` starts the release build, adds up the memory of the app and its WebView2 processes, and closes it. On a computer without the build tools, copy `crivo.exe` and the script over:

```powershell
powershell -ExecutionPolicy Bypass -File measure-memory.ps1 -Exe .\crivo.exe
```
