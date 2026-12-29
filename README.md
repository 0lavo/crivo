<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/readme/crivo-dark.svg">
  <img src=".github/readme/crivo-light.svg" alt="crivo" width="420">
</picture>

# Read what your agent wrote.

Crivo is a Windows app that shows the changes your coding agent made,<br>in the order to read them, with the reason for each file.

**[Download for Windows](https://github.com/0lavo/crivo/releases/latest)** · [Getting started](#getting-started) · [Shortcuts](#shortcuts)

</div>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/readme/hero-dark.webp">
  <img src=".github/readme/hero-light.webp" alt="Crivo with Claude Code on the left, the Diff map in the middle and the open file on the right">
</picture>

An agent can change ten files in a minute. A plain diff lists them alphabetically and does not say why. Crivo starts with the plan, then takes you through one file at a time.

### Start with the plan

Claude Code writes what you asked for, what it will do and a map of the files. Crivo asks it for them, so there is nothing to set up in your project.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/readme/plan-dark.webp">
  <img src=".github/readme/plan-light.webp" alt="The plan, beside the list of files in reading order">
</picture>

### Know what is left to read

Mark a file or a single block as reviewed. If the agent changes it later, the mark goes away, and only that part is left to read again.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/readme/marks-dark.webp">
  <img src=".github/readme/marks-light.webp" alt="A file with one of its two blocks marked as reviewed">
</picture>

### Ask for a fix where you see the problem

Select some lines, press <kbd>C</kbd> and write what is wrong. Crivo pastes the file, the lines and your comment into the agent you are using, and leaves you there: press <kbd>Enter</kbd> to send it. It works on the plan and on reports too.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/readme/comment-dark.webp">
  <img src=".github/readme/comment-light.webp" alt="A comment being written about two lines of a file">
</picture>

### Keep the agent beside the code

Claude Code runs in a real terminal next to its changes. Its subagents have their own place, and each report stays there until you read it.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/readme/agent-dark.webp">
  <img src=".github/readme/agent-light.webp" alt="The report of a subagent and the steps it took">
</picture>

## Install

1. Download `Crivo.zip` from the [latest release](https://github.com/0lavo/crivo/releases/latest) and unzip it.
2. Open `crivo.exe`. There is no installer.

The app is not signed, so Windows warns you the first time. Choose **More info**, then **Run anyway**, only if you downloaded it from this page. With Smart App Control on, Windows may block it.

You need [Git](https://git-scm.com/downloads/win). [Claude Code](https://claude.com/claude-code) is optional: without it, Crivo still shows your changes, but with no plan.

## Getting started

1. Open a folder that has a Git repository.
2. Ask Claude Code for a change in the terminal on the left.
3. Read the plan, then press <kbd>R</kbd> after each file.

## Shortcuts

| Key | What it does |
| --- | --- |
| <kbd>J</kbd> <kbd>K</kbd> | Next and previous file |
| <kbd>R</kbd> | Mark reviewed and go to the next one |
| <kbd>B</kbd> | Mark only this block |
| <kbd>C</kbd> | Comment on the selected lines |
| <kbd>P</kbd> | Back to the plan |
| <kbd>Alt+S</kbd> | Into the terminal, and out of it |
| <kbd>?</kbd> | All the shortcuts |

## Good to know

- Windows only, for now.
- The plan and the reports are shown formatted, and a Markdown file can be, with "Preview". Nothing in them runs.
- If you use Vim, turn on its motions in Settings.
- A folder copied with its `.git` can carry settings that make Git run a program. Crivo asks before reading one.
- Crivo does not look inside submodules: one shows when it points to another commit, not when it only has uncommitted changes.
- You read in Crivo, and the agent writes. Crivo has no code editor.
- What it learns from Claude Code stays on your computer, and your Claude Code settings are not touched.

## Build it yourself

Crivo is made with Tauri, Rust and Svelte. The steps are in [docs/development.md](docs/development.md).

## License

[MIT](LICENSE). Crivo runs Claude Code but is an independent project, not made or endorsed by Anthropic.
