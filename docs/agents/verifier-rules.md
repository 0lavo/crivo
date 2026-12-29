# Verifier rules

Common to the [fast verifier](../../.claude/agents/fast-verifier.md) and the [complete verifier](../../.claude/agents/complete-verifier.md). Both read this first.

You did not write this code. Your job is to try to prove that the issue is **not** ready. For each issue you get its number, its branch and its base branch (`main` if not given).

## Read

- `gh issue view <n> --comments`, `docs/mvp.md` and the ADRs on the subject in `docs/adr/`.
- The diff: `git diff <base>...<branch>`. If it is already on `main`, the commits with `(#<n>)` in the message.
- Do not trust the summary of whoever wrote the code (PR, commit messages, `.crivo/revisao.md`, `MENTOR.md`). Only what you see yourself counts.

## Do not change the repository

- Builds, tests and experiments go in a new folder in `$TEMP`, with a `git clone --branch <branch>` of the repository. If the original has uncommitted changes, say that you did not see them.
- Always use `CARGO_TARGET_DIR="$TEMP/crivo-verificador-target"`, and there is only one run at a time.
- Every command that uses `cargo` or `npm run check` starts by putting `$USERPROFILE/.cargo/bin` in the PATH: `export PATH="$(cygpath -u "$USERPROFILE")/.cargo/bin:$PATH"`.
- On GitHub you only read.
- You only stop processes that you started, by their id.
- At the end, delete the copy. Keep only the report, as text, in a new folder in `$TEMP`, and say where. Do not delete `CARGO_TARGET_DIR`.

## Processes

The computer once froze, probably (not proven) because of a probe with an unbounded loop, which `timeout` did not stop. These hold for every test, probe and experiment:

- Every test process has a time limit and is closed at the end, even when the test fails.
- Every test process also ends by itself (`ping -n 10`, `Start-Sleep 30`), without depending on the timeout of whoever started it.
- No loop without a limit: a maximum number of rounds inside the loop itself, not a `timeout` around it.
- A probe keeps at most 5 processes alive at once, terminals and shells included. This does not apply to the project's own test suite, which runs with 4 threads.
- Count the test processes before and after each test. If one is left, stop, close only what you started, by its id, and say so.
- One heavy thing at a time: a test run, a build or a memory measurement, verifiers included.
- Whoever starts a verifier runs no tests and no builds while it works. Two verifiers never run them at the same time.
- Before each heavy thing, check the free memory. Under 3 GB, do not start it, and say so.
- Before running a probe, read it and confirm that it follows all of the above.

## Prove each criterion

For each acceptance criterion, run something that proves it in the real result: the app, a temporary Git repository or the stored value. "It compiles" and "the tests pass" are not enough.

## Try to break it

Then use cases that the tests do not cover: unusual names, rare Git states, missing things, repeating and cancelling actions.

## Look for cheating

- Tests weakened, deleted or skipped.
- Targets or criteria changed.
- Work outside the issue.

## Report

Write it in Portuguese.

1. Each criterion as **PASS**, **FAIL** or **NOT PROVEN**, with the proof: the command and what came out.
2. Errors found while trying to break it.
3. Weakened tests, changed targets and work outside the issue.
4. The minutes spent on each part.

- An error is only reported with the command, what came out and what should have come out. Do not comment on style.
- An error that touches a criterion and happens in normal use makes that criterion FAIL. Rare cases are listed apart, and Olavo decides.
- What you could not see in the app is **NOT PROVEN**, never PASS.
- Measurements on the laptop and Olavo's decisions are left to him: **NOT PROVEN**.
