import assert from "node:assert/strict";
import { test } from "node:test";
import { readDiff } from "../src/diff.ts";
import { findInDiff } from "../src/find.ts";

/** "keep", "old" replaced by "new", "keep too". */
const edited = readDiff("keep\nold value\nkeep too\n", "@@ -1,3 +1,3 @@\n keep\n-old value\n+new value\n keep too\n");

const where = (diff: ReturnType<typeof readDiff>, query: string) =>
  findInDiff(diff, query).map((m) => `${m.removed ? "-" : ""}${m.line}:${m.from}-${m.to}`);

test("finds the text in the lines of the new file, whatever its case", () => {
  assert.deepEqual(where(edited, "KEEP"), ["1:0-4", "3:0-4"]);
  assert.deepEqual(where(edited, "new"), ["2:0-3"]);
});
