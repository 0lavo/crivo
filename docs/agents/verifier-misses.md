# Verifier misses

One line for each miss of the [fast verifier](../../.claude/agents/fast-verifier.md) or the [complete verifier](../../.claude/agents/complete-verifier.md). These count as a miss:

- an error in a criterion that a verifier gave PASS, whoever finds it;
- a FAIL from a verifier that turned out to be wrong.

A **NOT PROVEN** does not count.

| Date | Issue | Verifier | What got through | Who caught it | What changed |
|---|---|---|---|---|---|
| 2026-12-24 | #6 | Complete (then `verificador`) | A binary that was only moved, or only had its mode changed, is shown as text | Fast verifier | New test |
