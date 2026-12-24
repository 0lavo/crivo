import assert from "node:assert/strict";
import { test } from "node:test";
import { loadMarks, reviewState, saveBlockMark, saveMark } from "../src/marks.ts";

/** The part of the browser's `localStorage` that the marks use. */
function storage() {
  const items = new Map<string, string>();
  return {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
  };
}

const file = { path: "src/a.ts", version: "v1" };

test("a mark is still there after the app is closed and opened again", () => {
  const store = storage();
  assert.equal(reviewState(loadMarks(store, "C:/repo", "work"), file), "pending");

  const marks = saveMark(store, "C:/repo", "work", file, true);
  assert.equal(reviewState(marks, file), "reviewed");
  assert.equal(reviewState(loadMarks(store, "C:/repo", "work"), file), "reviewed");
});

test("a file whose content changed is no longer reviewed", () => {
  const store = storage();
  const marks = saveMark(store, "C:/repo", "work", file, true);
  const edited = { ...file, version: "v2" };

  assert.equal(reviewState(marks, edited), "changed");
  assert.equal(reviewState(saveMark(store, "C:/repo", "work", edited, true), edited), "reviewed");
});

test("a mark can be taken back", () => {
  const store = storage();
  saveMark(store, "C:/repo", "work", file, true);

  assert.equal(reviewState(saveMark(store, "C:/repo", "work", file, false), file), "pending");
  assert.equal(reviewState(loadMarks(store, "C:/repo", "work"), file), "pending");
});

test("each repository and each branch has its own marks", () => {
  const store = storage();
  saveMark(store, "C:/repo", "work", file, true);

  assert.equal(reviewState(loadMarks(store, "C:/repo", "other"), file), "pending");
  assert.equal(reviewState(loadMarks(store, "C:/repo2", "work"), file), "pending");
});

test("a storage that holds something else counts as nothing reviewed", () => {
  for (const held of ["not json", "null", "[1]", '"text"']) {
    const store = { getItem: () => held, setItem: () => {} };

    assert.deepEqual(loadMarks(store, "C:/repo", "work"), {}, held);
  }
});

/** A file with these blocks; the version stands for everything in it. */
const withBlocks = (version: string, ...blocks: string[]) => ({ path: "src/b.ts", version, blocks });

test("a file is reviewed when all of its blocks are", () => {
  const store = storage();
  const two = withBlocks("v1", "one:0", "two:0");

  assert.equal(reviewState(saveBlockMark(store, "C:/repo", "work", two, 0, true), two), "pending");
  assert.equal(reviewState(saveBlockMark(store, "C:/repo", "work", two, 1, true), two), "reviewed");
  // Taking one back is not a change of the file.
  assert.equal(reviewState(saveBlockMark(store, "C:/repo", "work", two, 1, false), two), "pending");
});
