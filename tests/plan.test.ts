import assert from "node:assert/strict";
import { test } from "node:test";
import { readPlan } from "../src/plan.ts";

const written = `---
branch: feat/x
---
## Request
Add the thing.

## Plan
- First step
- Second step

## Diff map
1. \`src/b.ts\`: the new type
2. \`src/a.ts\`: uses it,
   in two places
`;

test("reads the sections of the plan and the entries of the diff map", () => {
  assert.deepEqual(readPlan(written, "feat/x"), {
    sections: [
      { title: "Request", body: "Add the thing." },
      { title: "Plan", body: "- First step\n- Second step" },
    ],
    entries: [
      { path: "src/b.ts", reason: "the new type" },
      { path: "src/a.ts", reason: "uses it, in two places" },
    ],
  });
});

test("says why there is no plan: no file, another branch, or not the expected format", () => {
  const problems = [
    readPlan(null, "feat/x"),
    readPlan(written, "feat/other"),
    readPlan("# Notes\n\nSomething else.\n", "feat/x"),
    readPlan("---\nbranch: feat/x\n---\nNo sections.\n", "feat/x"),
    readPlan("---\nbranch: feat/x\n---\n## Diff map\n- src/a.ts: a bullet\n", "feat/x"),
  ].map((plan) => "problem" in plan && plan.problem);

  assert.deepEqual(problems, [
    "There is no .crivo/revisao.md.",
    'The plan in .crivo/revisao.md is for the branch "feat/x".',
    ".crivo/revisao.md is not in the expected format.",
    ".crivo/revisao.md is not in the expected format.",
    ".crivo/revisao.md is not in the expected format.",
  ]);
});
