import assert from "node:assert/strict";
import { test } from "node:test";
import { blockKeys } from "../src/blocks.ts";
import { readDiff } from "../src/diff.ts";
import { loadMarks, migrateMarks, reviewedBlocks, reviewState, saveBlockMark, saveMark } from "../src/marks.ts";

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

test("only the block that changed is unmarked, and the file says it changed", () => {
  const store = storage();
  const before = withBlocks("v1", "one:0", "two:0");
  const marks = saveMark(store, "C:/repo", "work", before, true);
  assert.equal(reviewState(marks, before), "reviewed");

  const edited = withBlocks("v2", "one:0", "other:0");
  assert.deepEqual(reviewedBlocks(marks, edited), [true, false]);
  assert.equal(reviewState(marks, edited), "changed");
});

test("what comes from main outside the blocks leaves the file reviewed", () => {
  const store = storage();
  const marks = saveMark(store, "C:/repo", "work", withBlocks("v1", "one:0"), true);

  assert.equal(reviewState(marks, withBlocks("v2", "one:0")), "reviewed");
});

test("a new block in a reviewed file says it changed", () => {
  const store = storage();
  const marks = saveMark(store, "C:/repo", "work", withBlocks("v1", "one:0"), true);

  assert.equal(reviewState(marks, withBlocks("v2", "one:0", "new:0")), "changed");
  // Looking at the new one settles it.
  const after = saveBlockMark(store, "C:/repo", "work", withBlocks("v2", "one:0", "new:0"), 1, true);
  assert.equal(reviewState(after, withBlocks("v2", "one:0", "new:0")), "reviewed");
});

test("a mark saved for the whole file, still valid, passes to all its blocks", () => {
  const store = storage();
  // As the app saved it before there were blocks.
  saveMark(store, "C:/repo", "work", { path: "src/b.ts", version: "v1" }, true);
  saveMark(store, "C:/repo", "work", { path: "src/old.ts", version: "v1" }, true);

  const files = [withBlocks("v1", "one:0", "two:0"), { ...withBlocks("v2", "x:0"), path: "src/old.ts" }];
  migrateMarks(store, "C:/repo", "work", files);

  // Then main brings in something outside the blocks: it is the blocks that count.
  const marks = loadMarks(store, "C:/repo", "work");
  assert.equal(reviewState(marks, withBlocks("v9", "one:0", "two:0")), "reviewed");
  // One that was no longer valid stays as it was.
  assert.equal(reviewState(marks, files[1]), "changed");
});

test("a file with no blocks is marked by its content, as a whole", () => {
  const store = storage();
  const binary = { path: "a.png", version: "v1", blocks: [] };
  const marks = saveMark(store, "C:/repo", "work", binary, true);

  assert.equal(reviewState(marks, binary), "reviewed");
  assert.equal(reviewState(marks, { ...binary, version: "v2" }), "changed");
});

/** A file that changed "x" in two places, the first of them into `first`. */
const twins = (version: string, first: string) =>
  withBlocks(version, ...blockKeys(readDiff("x\nm\nx\n", `@@ -1,3 +1,3 @@\n-x\n+${first}\n m\n-x\n+y\n`)));

test("when a block changes, its mark does not pass to an identical one never read", () => {
  const store = storage();
  const marks = saveBlockMark(store, "C:/repo", "work", twins("v1", "y"), 0, true);

  assert.deepEqual(reviewedBlocks(marks, twins("v2", "z")), [false, false]);
});

test("with both identical blocks read, the one that did not change stays reviewed", () => {
  const store = storage();
  const marks = saveMark(store, "C:/repo", "work", twins("v1", "y"), true);

  assert.deepEqual(reviewedBlocks(marks, twins("v2", "z")), [false, true]);
});

test("a file with thousands of blocks does not freeze the screen", () => {
  const store = storage();
  const many = (version: string, tag: string) =>
    withBlocks(version, ...Array.from({ length: 20_000 }, (_, i) => `${tag}${i}:0/1`));
  const marks = saveMark(store, "C:/repo", "work", many("v1", "a"), true);

  const before = performance.now();
  assert.equal(reviewState(marks, many("v2", "b")), "changed");
  assert.equal(reviewState(marks, many("v1", "a")), "reviewed");
  assert.ok(performance.now() - before < 250, `${performance.now() - before} ms`);
});

/** An "x" at lines 3, 10 and 17 (from 0), each among lines of its own. */
const apart = Array.from({ length: 24 }, (_, i) => (i % 7 === 3 ? "x" : `line ${i}`));

/** The blocks of `old` once the lines at `changed` become "y". */
function changing(old: string[], ...changed: number[]) {
  const patch = changed.map((i) => `@@ -${i + 1} +${i + 1} @@\n-${old[i]}\n+y\n`).join("");
  return withBlocks(`${changed}`, ...blockKeys(readDiff(old.join("\n") + "\n", patch)));
}

test("a mark does not follow the order to a copy that took the place of the one read", () => {
  const store = storage();
  const marks = saveBlockMark(store, "C:/repo", "work", changing(apart, 3, 10), 0, true);

  assert.deepEqual(reviewedBlocks(marks, changing(apart, 10, 17)), [false, false]);
});

test("what main brings next to a block that is the only one of its kind leaves it reviewed", () => {
  const store = storage();
  // Line 12 is not an "x": no other block takes out what this one does.
  const marks = saveBlockMark(store, "C:/repo", "work", changing(apart, 3, 12), 1, true);

  // The line two above the block read is another one now, in the old file and in the new.
  const merged = apart.map((line, i) => (i === 10 ? "from main" : line));
  assert.deepEqual(reviewedBlocks(marks, changing(merged, 3, 12)), [false, true]);
  // Nothing that was read is gone: the file is only not all read.
  assert.equal(reviewState(marks, changing(merged, 3, 12)), "pending");
});

test("two copies read, one goes and another comes: only the one that stayed is reviewed", () => {
  const store = storage();
  const marks = saveMark(store, "C:/repo", "work", changing(apart, 3, 10), true);

  const now = changing(apart, 10, 17);
  assert.deepEqual(reviewedBlocks(marks, now), [true, false]);
  assert.notEqual(reviewState(marks, now), "reviewed");
});

test("a copy that comes above the only one read is not reviewed, and the one read still is", () => {
  const store = storage();
  const marks = saveBlockMark(store, "C:/repo", "work", changing(apart, 10), 0, true);

  assert.deepEqual(reviewedBlocks(marks, changing(apart, 3, 10)), [false, true]);
});

test("three copies, the first read: when the third goes, the first stays reviewed", () => {
  const store = storage();
  const marks = saveBlockMark(store, "C:/repo", "work", changing(apart, 3, 10, 17), 0, true);

  assert.deepEqual(reviewedBlocks(marks, changing(apart, 3, 10)), [true, false]);
});

/** The same seven lines over and over: every "x" has the very same surroundings. */
const repeated = Array.from({ length: 4 }, () => ["a", "b", "c", "x", "d", "e", "f"]).flat();

test("copies with the same surroundings keep their marks only while it is clear which is which", () => {
  const store = storage();
  const one = saveBlockMark(store, "C:/repo", "work", changing(repeated, 10, 17), 0, true);
  // As many as before: the order tells them apart.
  assert.deepEqual(reviewedBlocks(one, changing(repeated, 10, 17)), [true, false]);
  // One fewer, and they were not all read.
  assert.deepEqual(reviewedBlocks(one, changing(repeated, 10)), [false]);

  const all = saveMark(store, "C:/repo", "work", changing(repeated, 10, 17), true);
  // All read: whichever is left was.
  assert.deepEqual(reviewedBlocks(all, changing(repeated, 17)), [true]);
  // One more: which is the new one cannot be said.
  assert.deepEqual(reviewedBlocks(all, changing(repeated, 3, 10, 17)), [false, false, false]);
});

test("marks saved before the surroundings stay valid on blocks alone, and never move to another", () => {
  const store = storage();
  // As the app of .crivo/serie-10-13 wrote them, "content:place/count": line 12 alone, and the
  // first of the two "x".
  const saved = {
    "src/b.ts": { blocks: ["7gwzn745qi:0/1"], whole: true },
    "src/c.ts": { blocks: ["2fiaakkodev:0/2"], whole: false },
  };
  store.setItem(`reviewed:["C:/repo","work"]`, JSON.stringify(saved));
  const marks = loadMarks(store, "C:/repo", "work");
  const alone = changing(apart, 12);
  const twice = (...changed: number[]) => ({ ...changing(apart, ...changed), path: "src/c.ts" });

  assert.equal(reviewState(marks, alone), "reviewed");
  // A repeated one may lose its mark, but it goes to no other: nothing says which was read.
  assert.deepEqual(reviewedBlocks(marks, twice(3, 10)), [false, false]);
  assert.deepEqual(reviewedBlocks(marks, twice(10, 17)), [false, false]);
});

test("a change on the last line does not disturb what surrounds the others", () => {
  const store = storage();
  const short = ["x", "a", "b", "c", "x", "d", "e"];
  const marks = saveBlockMark(store, "C:/repo", "work", changing(short, 0, 4), 1, true);

  assert.deepEqual(reviewedBlocks(marks, changing(short, 0, 4, 6)), [false, true, false]);
});

test("a block the app saw with a copy is no longer known by its content alone", () => {
  const store = storage();
  saveBlockMark(store, "C:/repo", "work", changing(apart, 10), 0, true);
  // The app opens the repository with a copy there too, and then with only the copy.
  migrateMarks(store, "C:/repo", "work", [changing(apart, 10, 17)]);
  const marks = migrateMarks(store, "C:/repo", "work", [changing(apart, 17)]);

  assert.deepEqual(reviewedBlocks(marks, changing(apart, 17)), [false]);
});

test("a copy the app showed as unread is not read once the other one goes", () => {
  const store = storage();
  saveBlockMark(store, "C:/repo", "work", changing(repeated, 3), 0, true);
  migrateMarks(store, "C:/repo", "work", [changing(repeated, 3, 10)]);
  const marks = migrateMarks(store, "C:/repo", "work", [changing(repeated, 10)]);

  assert.deepEqual(reviewedBlocks(marks, changing(repeated, 10)), [false]);
  assert.equal(reviewState(marks, changing(repeated, 10)), "changed");
});

test("a block that goes away and comes back is still read", () => {
  const store = storage();
  saveBlockMark(store, "C:/repo", "work", changing(apart, 3, 12), 1, true);
  // Line 12 is put back as it was, and later changed again.
  migrateMarks(store, "C:/repo", "work", [changing(apart, 3)]);
  const marks = migrateMarks(store, "C:/repo", "work", [changing(apart, 3, 12)]);

  assert.deepEqual(reviewedBlocks(marks, changing(apart, 3, 12)), [false, true]);
});

test("after two read copies become one, a new copy is not taken for the other", () => {
  const store = storage();
  saveMark(store, "C:/repo", "work", changing(repeated, 3, 10), true);
  migrateMarks(store, "C:/repo", "work", [changing(repeated, 10)]);
  const marks = migrateMarks(store, "C:/repo", "work", [changing(repeated, 10, 17)]);

  assert.deepEqual(reviewedBlocks(marks, changing(repeated, 10, 17)), [false, false]);
});

test("a block marked beside a copy is never taken by its content alone afterwards", () => {
  const store = storage();
  saveBlockMark(store, "C:/repo", "work", changing(apart, 3, 10), 0, true);
  // The copy never read goes, and then comes back while the one read is the one to go.
  migrateMarks(store, "C:/repo", "work", [changing(apart, 3)]);
  const marks = migrateMarks(store, "C:/repo", "work", [changing(apart, 10)]);

  assert.deepEqual(reviewedBlocks(marks, changing(apart, 10)), [false]);
});

test("marking another block does not make an earlier one known by its content alone", () => {
  const store = storage();
  saveBlockMark(store, "C:/repo", "work", changing(apart, 3, 10), 0, true);
  migrateMarks(store, "C:/repo", "work", [changing(apart, 3, 12)]);
  saveBlockMark(store, "C:/repo", "work", changing(apart, 3, 12), 1, true);
  const marks = migrateMarks(store, "C:/repo", "work", [changing(apart, 10, 12)]);

  assert.deepEqual(reviewedBlocks(marks, changing(apart, 10, 12)), [false, true]);
});

test("copies with the same surroundings, not all read, keep no mark while they are away", () => {
  const store = storage();
  saveBlockMark(store, "C:/repo", "work", changing(repeated, 3, 17), 0, true);
  // Both are put back; line 1 is another block, so the file is still in the diff.
  migrateMarks(store, "C:/repo", "work", [changing(repeated, 1)]);
  const marks = migrateMarks(store, "C:/repo", "work", [changing(repeated, 10, 24)]);

  assert.deepEqual(reviewedBlocks(marks, changing(repeated, 10, 24)), [false, false]);
});

test("a file that leaves the diff, or is left without blocks, keeps no mark on doubtful copies", () => {
  // It goes out of the diff, or what is left of its change is a rename.
  for (const meanwhile of [[], [withBlocks("renamed")]]) {
    const store = storage();
    saveBlockMark(store, "C:/repo", "work", changing(repeated, 3, 17), 0, true);
    migrateMarks(store, "C:/repo", "work", meanwhile);
    const marks = migrateMarks(store, "C:/repo", "work", [changing(repeated, 10, 24)]);

    assert.deepEqual(reviewedBlocks(marks, changing(repeated, 10, 24)), [false, false]);
  }
});

test("thousands of marks of a file that left the diff do not freeze each refresh", () => {
  const store = storage();
  const blocks = Array.from({ length: 20_000 }, (_, i) => `a${i}:0/1`);
  saveMark(store, "C:/repo", "work", withBlocks("v1", ...blocks), true);

  const before = performance.now();
  migrateMarks(store, "C:/repo", "work", []);
  assert.ok(performance.now() - before < 250, `${performance.now() - before} ms`);
});
