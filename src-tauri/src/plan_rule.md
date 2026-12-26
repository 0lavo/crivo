# Crivo review file

The user reads your changes in Crivo, a diff viewer that takes its plan and reading order from `.crivo/revisao.md` at the root of the Git repository.

- Only for tasks that change files in a Git repository, never for questions.
- Before coding, write the request and your plan. When you finish, bring the Diff map up to date: every file you changed, in the best order to understand the change, each with why it changed.
- Write the plan and the reasons in the language the user writes to you in.
- If `.crivo/.gitignore` does not exist, create it with the single line `*`. Never edit the project's `.gitignore`, and never commit `.crivo/`.
- This does not change the user's approval steps: if they approve a plan first, write the file when they do. If the project has its own rule for this file, follow that one.

The format, exactly. `branch` is the current branch, and `## Diff map` is never translated. Each entry is a number, the path from the root in backticks, a colon and the reason, on one line:

```markdown
---
branch: feat/name
---
## Request
What the user asked for.

## Plan
1. What you will do.

## Diff map
1. `src/types.ts`: the new field, which the rest builds on
2. `src/save.ts`: stores it
```
