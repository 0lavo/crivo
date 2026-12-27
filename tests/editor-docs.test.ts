import assert from "node:assert/strict";
import { test } from "node:test";
import { readDiff } from "../src/diff.ts";
import { editorDocs } from "../src/editor-docs.ts";

const docs = (old: string, patch: string) => editorDocs(readDiff(old, patch));

test("adds the editor's empty last line only when a change reaches the end", () => {
  const start = docs("1\n2\n", "@@ -1 +1 @@\n-1\n+one\n");
  const unchangedEnd = docs("1\n2\n3\n4\n5\n6\n", "@@ -1 +1 @@\n-1\n+one\n");
  const changedEnd = docs("1\n2\n", "@@ -2 +2 @@\n-2\n+two\n");

  // Otherwise the bar over the unchanged lines at the end counts one too many.
  assert.deepEqual(
    [start, unchangedEnd, changedEnd].map((one) => [one.old, one.current, one.tail]),
    [
      [["1", "2"], ["one", "2"], false],
      [["1", "2", "3", "4", "5", "6"], ["one", "2", "3", "4", "5", "6"], false],
      [["1", "2", ""], ["1", "two", ""], true],
    ],
  );
});

test("an empty side is one empty line, which the editor needs", () => {
  const added = docs("", "@@ -0,0 +1 @@\n+a\n");
  const deleted = docs("a\n", "@@ -1 +0,0 @@\n-a\n");

  assert.deepEqual([added.old, added.current], [[""], ["a", ""]]);
  assert.deepEqual([deleted.old, deleted.current], [["a", ""], [""]]);
});
