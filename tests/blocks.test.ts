import assert from "node:assert/strict";
import { test } from "node:test";
import { blockKeys } from "../src/blocks.ts";
import { readDiff } from "../src/diff.ts";

const keys = (old: string, patch: string) => blockKeys(readDiff(old, patch));

test("a block is known by what it takes out and puts in, wherever it is", () => {
  const before = keys("a\nb\nc\n", "@@ -1,3 +1,3 @@\n a\n-b\n+B\n c\n");
  const moved = keys("x\ny\nz\na\nb\nc\n", "@@ -4,3 +4,3 @@\n a\n-b\n+B\n c\n");
  const other = keys("a\nb\nc\n", "@@ -1,3 +1,3 @@\n a\n-b\n+Z\n c\n");

  assert.equal(before.length, 1);
  assert.deepEqual(moved, before);
  assert.notDeepEqual(other, before);
});

test("identical blocks are told apart by their order", () => {
  const twice = keys("x\nm\nx\n", "@@ -1,3 +1,3 @@\n-x\n+y\n m\n-x\n+y\n");

  assert.equal(twice.length, 2);
  assert.notEqual(twice[0], twice[1]);
  // The first of them has the key it would have alone.
  assert.equal(twice[0], keys("x\nm\n", "@@ -1,2 +1,2 @@\n-x\n+y\n m\n")[0]);
});
