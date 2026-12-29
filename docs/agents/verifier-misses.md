# Verifier misses

One line for each miss of the [fast verifier](../../.claude/agents/fast-verifier.md) or the [complete verifier](../../.claude/agents/complete-verifier.md). These count as a miss:

- an error in a criterion that a verifier gave PASS, whoever finds it;
- a FAIL from a verifier that turned out to be wrong.

A **NOT PROVEN** does not count.

| Date | Issue | Verifier | What got through | Who caught it | What changed |
|---|---|---|---|---|---|
| 2026-12-24 | #6 | Complete (then `verificador`) | A binary that was only moved, or only had its mode changed, is shown as text | Fast verifier | New test |
| 2026-12-25 | #13 | Fast | Of two identical blocks the first was read; it left, another came, and that one showed as read. Reported as a rare case, with the criterion given PASS | Olavo | New tests |
| 2026-12-25 | #13 | Fast | Marking another block made one marked beside a copy count as alone, and its mark passed to a copy never read; rules given PASS | Fast verifier (next run) | New test |
| 2026-12-25 | #13 | Fast | A file that left the diff kept the mark of copies not all read, which then passed to another; rules given PASS | Fast verifier (later run) | New test |
| 2026-12-26 | #37 | Fast | Wrong FAIL: Escape was said to repeat the last "yes"; it was proved with `requestClose()` in headless Edge, and a real Escape in the app's WebView2 clears the answer | Author, reproducing before the fix | Hardened anyway (new test). No rule change: the one tried on a copy (no FAIL from a simulated action outside the app) also turned a real error of that version into NOT PROVEN |
| 2026-12-27 | #42 | Fast | A message typed while Claude fixed the plan started another request and had it asked again; "the check at the end" given PASS | Fast verifier (next run) | New test |
| 2026-12-28 | none (`feat/comment-anywhere`) | Fast | Wrong FAIL: the conversation's name was said to pass to the next project; read from a `grep`, it missed the effect on the folder that calls `newClaude` and clears it | Author, reading the code | Nothing yet: a rule change waits for Olavo |
| 2026-12-29 | none (`fix/untrusted-repo-config`) | Fast | A partial clone whose main branch had moved on no longer opened, with Git's own words for why; "a normal repository opens as before" given PASS | Author, in review | New test |
