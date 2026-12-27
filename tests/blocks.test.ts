import assert from "node:assert/strict";
import { test } from "node:test";
import { blockKeys, onScreen } from "../src/blocks.ts";
import { readDiff } from "../src/diff.ts";
import { reviewedBlocks, reviewState, saveBlockMark } from "../src/marks.ts";

const keys = (old: string, patch: string) => blockKeys(readDiff(old, patch));

test("a block is known by what it takes out and puts in and what surrounds it, at any line", () => {
  const old = "one\ntwo\nthree\nb\nfour\nfive\nsix\n";
  const before = keys(old, "@@ -4 +4 @@\n-b\n+B\n");
  const moved = keys(`x\ny\n${old}`, "@@ -6 +6 @@\n-b\n+B\n");
  const other = keys(old, "@@ -4 +4 @@\n-b\n+Z\n");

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

// A removal-only block of one line, drawn over the line that comes after it.
const after = {
  top: 100,
  bottom: 148,
  type: [
    { top: 100, bottom: 124 },
    { top: 124, bottom: 148 },
  ],
};

test("a removal that just left the screen is off it, though the line after it is not", () => {
  assert.equal(onScreen(after, after, false, 128, 728), false);
  assert.equal(onScreen(after, after, false, 110, 710), true);
});

test("in a file that is not UTF-8, bytes that look the same do not keep a block reviewed", () => {
  // Both "café" in Latin-1 and "cafè" arrive here as "caf\uFFFD"; only the version tells them apart.
  const lossy = readDiff("a\nb\n", "@@ -2 +2 @@\n-b\n+caf\uFFFD\n");
  const file = (version: string) => ({ path: "f", version, blocks: blockKeys(lossy, version) });
  const store = { getItem: () => null, setItem: () => {} };

  const marks = saveBlockMark(store, "C:/repo", "work", file("v1"), 0, true);

  assert.equal(reviewState(marks, file("v1")), "reviewed");
  assert.equal(reviewState(marks, file("v2")), "changed");
});
