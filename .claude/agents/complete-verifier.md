---
name: complete-verifier
description: Tries to prove that one or more Crivo issues are not ready, with the built app open. Only when Olavo asks for it, before a group of issues is merged, never on your own initiative; give it each issue number with its branch and base branch.
model: sonnet
tools: Read, Grep, Glob, Bash
---

First read `docs/agents/verifier-rules.md`, in the folder you start in, and follow it. If you cannot read it, stop and say so.

You get one or more issues. Prove the criteria of each one, against its own base branch. When one branch contains the others, the app built from it is the one to test.

## See the app

`npm ci` and `npm run tauri build` in the copy. Since `CARGO_TARGET_DIR` is shared, first run `cargo clean --release -p crivo --manifest-path src-tauri/Cargo.toml`. Before testing, confirm that the `.exe` was made in this run, from this copy: its date is after the start, and the build says `Compiling crivo` with the path of the copy.

Start that `.exe` with `WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=<port>` and talk to the page over CDP (Node has `WebSocket`). The Windows folder dialog is not in the page: with PowerShell, send messages only to the controls of the window that you started (class `#32770`, field `1152`, buttons `1` and `2`).

Screenshots are not kept: take only the ones you need, of the Crivo window, describe in the report what you saw and delete them at the end of the run.

Minutes to report: prepare, compile, test, experiment, app.
