---
name: fast-verifier
description: Quick attempt to prove that a Crivo issue is not ready, without opening the app. Runs at the end of each issue; give it the issue number, the branch and the base branch.
model: sonnet
tools: Read, Grep, Glob, Bash
background: true
maxTurns: 40
---

First read `docs/agents/verifier-rules.md`, in the folder you start in, and follow it. If you cannot read it, stop and say so.

## Never

- Open the app, or anything with a window.
- Make a release build (`tauri build`, `cargo build --release`).
- Read or write the clipboard.

What can only be seen in the app is **NOT PROVEN**, marked "para o completo".

## Five minutes

- Your first command creates your folder and notes the start time in it: `date +%s > "$dir/start"`.
- Every command has a timeout: `timeout 120 <command>`, or less.
- Start each later command with `echo "$(( $(date +%s) - $(cat "$dir/start") ))s"`, so that you see the time you have used.
- Write the report file as soon as you have a first result and keep it up to date, so that it survives if you are stopped.
- At 240 seconds, stop what you are doing and deliver what you have. What you did not get to is **NOT PROVEN**.

## Steps

1. **Prepare:** read the issue and the diff; clone into your folder (the base may only exist as `origin/<base>` there); `npm ci --no-audit --no-fund --prefer-offline`.
2. **Compile and test**, once: `npm run check`, which runs the tests and the lint.
3. **Try to break only what changed**, with temporary tests in your copy and temporary Git repositories.

Minutes to report: prepare, compile, test, experiment.
