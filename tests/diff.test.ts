import assert from "node:assert/strict";
import { test } from "node:test";
import { readDiff } from "../src/diff.ts";

test("applies Git's hunks to the old file and says which lines changed", () => {
  const diff = readDiff("1\n2\n3\n4\n5\n6\n", "@@ -2 +2,2 @@\n-2\n+two\n+more\n@@ -5 +5,0 @@\n-5\n");

  assert.equal(diff.newText, "1\ntwo\nmore\n3\n4\n6\n");
  assert.deepEqual(diff.changes, [
    { fromA: 1, toA: 2, fromB: 1, toB: 3 },
    { fromA: 4, toA: 5, fromB: 5, toB: 5 },
  ]);
});
