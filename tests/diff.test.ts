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

test("keeps or drops the final line break as the hunks say", () => {
  const added = readDiff("", "@@ -0,0 +1,2 @@\n+a\n+b\n\\ No newline at end of file\n");
  const deleted = readDiff("a\nb\n", "@@ -1,2 +0,0 @@\n-a\n-b\n");
  const gained = readDiff("a\nb", "@@ -1,2 +1,2 @@\n a\n-b\n\\ No newline at end of file\n+b\n");
  const lost = readDiff("a\n", "@@ -1 +1 @@\n-a\n+a\n\\ No newline at end of file\n");
  const untouched = readDiff("1\n2\n3", "@@ -1 +1 @@\n-1\n+one\n");

  assert.deepEqual(
    [added, deleted, gained, lost, untouched].map((diff) => diff.newText),
    ["a\nb", "", "a\nb\n", "a", "one\n2\n3"],
  );
});

test("shows the same lines whether the files end them with CRLF or LF", () => {
  const diff = readDiff("a\r\nb\r\n", "@@ -1,2 +1,2 @@\n a\r\n-b\r\n+B\r\n");

  assert.equal(diff.newText, "a\nB\n");
  assert.equal(diff.oldDoc, "a\nb\n");
});

test("joins the two halves of a file that changed type", () => {
  const diff = readDiff("content\n", "@@ -1 +0,0 @@\n-content\n@@ -0,0 +1 @@\n+target\n\\ No newline at end of file\n");

  assert.equal(diff.newText, "target");
  assert.deepEqual(diff.changes, [{ fromA: 0, toA: 1, fromB: 0, toB: 1 }]);
});

test("adds the editor's empty last line only when a change reaches the end", () => {
  const start = readDiff("1\n2\n", "@@ -1 +1 @@\n-1\n+one\n");
  const unchangedEnd = readDiff("1\n2\n3\n4\n5\n6\n", "@@ -1 +1 @@\n-1\n+one\n");
  const changedEnd = readDiff("1\n2\n", "@@ -2 +2 @@\n-2\n+two\n");

  // Otherwise the bar over the unchanged lines at the end counts one too many.
  assert.deepEqual(
    [start, unchangedEnd, changedEnd].map((diff) => [diff.oldDoc, diff.newDoc]),
    [
      ["1\n2", "one\n2"],
      ["1\n2\n3\n4\n5\n6", "one\n2\n3\n4\n5\n6"],
      ["1\n2\n", "1\ntwo\n"],
    ],
  );
});
