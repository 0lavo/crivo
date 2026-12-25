import assert from "node:assert/strict";
import { test } from "node:test";
import { blockKeys } from "../src/blocks.ts";
import { readDiff } from "../src/diff.ts";
import { reviewedBlocks, saveBlockMark } from "../src/marks.ts";

const keys = (old: string, patch: string) => blockKeys(readDiff(old, patch));

test("a block is known by what it takes out and puts in, wherever it is", () => {
  const before = keys("a\nb\nc\n", "@@ -1,3 +1,3 @@\n a\n-b\n+B\n c\n");
  const moved = keys("x\ny\nz\na\nb\nc\n", "@@ -4,3 +4,3 @@\n a\n-b\n+B\n c\n");
  const other = keys("a\nb\nc\n", "@@ -1,3 +1,3 @@\n a\n-b\n+Z\n c\n");

  // The keys carry what is around too, so it is the mark that must find the block again.
  const store = { getItem: () => null, setItem: () => {} };
  const file = (blocks: string[]) => ({ path: "f", version: "v", blocks });
  const marks = saveBlockMark(store, "C:/repo", "work", file(before), 0, true);

  assert.equal(before.length, 1);
  assert.deepEqual(reviewedBlocks(marks, file(moved)), [true]);
  assert.deepEqual(reviewedBlocks(marks, file(other)), [false]);
});

test("identical blocks are told apart by their order", () => {
  const twice = keys("x\nm\nx\n", "@@ -1,3 +1,3 @@\n-x\n+y\n m\n-x\n+y\n");

  assert.equal(twice.length, 2);
  assert.notEqual(twice[0], twice[1]);
});
