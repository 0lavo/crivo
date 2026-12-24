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
