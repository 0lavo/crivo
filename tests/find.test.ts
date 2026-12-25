import assert from "node:assert/strict";
import { test } from "node:test";
import { readDiff } from "../src/diff.ts";
import { findInDiff, nearestLine } from "../src/find.ts";

/** "keep", "old" replaced by "new", "keep too". */
const edited = readDiff("keep\nold value\nkeep too\n", "@@ -1,3 +1,3 @@\n keep\n-old value\n+new value\n keep too\n");

const where = (diff: ReturnType<typeof readDiff>, query: string) =>
  findInDiff(diff, query).map((m) => `${m.removed ? "-" : ""}${m.line}:${m.from}-${m.to}`);

test("finds the text in the lines of the new file, whatever its case", () => {
  assert.deepEqual(where(edited, "KEEP"), ["1:0-4", "3:0-4"]);
  assert.deepEqual(where(edited, "new"), ["2:0-3"]);
});

test("finds it in the removed lines too, each before the lines that took their place", () => {
  assert.deepEqual(where(edited, "value"), ["-2:4-9", "2:4-9"]);
  // Removed at the very end, and a whole file deleted.
  assert.deepEqual(where(readDiff("a\nold end\n", "@@ -1,2 +1 @@\n a\n-old end\n"), "a"), ["1:0-1"]);
  assert.deepEqual(where(readDiff("a\nold end\n", "@@ -1,2 +1 @@\n a\n-old end\n"), "end"), ["-2:4-7"]);
  assert.deepEqual(where(readDiff("gone\nline\n", "@@ -1,2 +0,0 @@\n-gone\n-line\n"), "line"), ["-2:0-4"]);
});

test("takes the text as it is, and nothing typed finds nothing", () => {
  const file = readDiff("a.b (x)\naxb\n", "");
  assert.deepEqual(where(file, "a.b ("), ["1:0-5"]);
  assert.deepEqual(where(file, ""), []);
});

test("a result opens on the line that holds it, even if the screen is older than the search", () => {
  const shown = "a\nneedle\nb\nc\nneedle\n";
  assert.equal(nearestLine(shown, 2, "needle"), 2);
  // The search read a file with two more lines on top.
  assert.equal(nearestLine(shown, 7, "needle"), 5);
  assert.equal(nearestLine(shown, 3, "needle"), 2);
  // Not there at all: the same number, within the file.
  assert.equal(nearestLine(shown, 90, "absent"), 5);
});
