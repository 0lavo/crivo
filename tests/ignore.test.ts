import assert from "node:assert/strict";
import { test } from "node:test";
import { ignore, loadIgnored, reopened, seenState, splitIgnored, stopIgnoring } from "../src/ignore.ts";

// Every folder of it, as for a file in folders with nothing Git tracks.
const folders = (path: string) => [...path.matchAll(/\//g)].map((slash) => path.slice(0, slash.index + 1));
const file = (path: string, untracked = true) => ({ path, untracked, folders: untracked ? folders(path) : [] });
const paths = (files: { path: string }[]) => files.map((file) => file.path);

test("an ignored file or folder is taken out of the list, and nothing else", () => {
  const files = [file(".impeccable/a.json"), file(".impeccable/deep/b.json"), file(".impeccable-not/c"), file("notes.txt"), file("notes.txt.bak")];
  const { shown, hidden } = splitIgnored(files, [".impeccable/", "notes.txt"]);
  assert.deepEqual(paths(shown), [".impeccable-not/c", "notes.txt.bak"]);
  assert.deepEqual(
    hidden.map(({ file, rules }) => [file.path, rules]),
    [[".impeccable/a.json", [".impeccable/"]], [".impeccable/deep/b.json", [".impeccable/"]], ["notes.txt", ["notes.txt"]]],
  );
});

test("a file Git tracks always shows, whatever was ignored", () => {
  const { shown, hidden } = splitIgnored([file("a/kept.ts", false), file("a/new.ts")], ["a/", "a/kept.ts"]);
  assert.deepEqual(paths(shown), ["a/kept.ts"]);
  assert.deepEqual(hidden.map(({ file }) => file.path), ["a/new.ts"]);
});

function store() {
  const held = new Map<string, string>();
  return { getItem: (key: string) => held.get(key) ?? null, setItem: (key: string, value: string) => void held.set(key, value) };
}

test("what was ignored is kept for that repository until it is taken back", () => {
  const kept = store();
  ignore(kept, "C:/a", ".impeccable/");
  assert.deepEqual(ignore(kept, "C:/a", "notes.txt"), [".impeccable/", "notes.txt"]);
  // Once is enough.
  assert.deepEqual(ignore(kept, "C:/a", "notes.txt"), [".impeccable/", "notes.txt"]);
  assert.deepEqual(loadIgnored(kept, "C:/b"), []);
  assert.deepEqual(stopIgnoring(kept, "C:/a", [".impeccable/"]), ["notes.txt"]);
  assert.deepEqual(loadIgnored(kept, "C:/a"), ["notes.txt"]);
});

test("a change to ignored files only is not one to tell of", () => {
  const found = (path: string, stamp: string) => ({ path, stamp, folders: folders(path) });
  const seen = (untracked: ReturnType<typeof found>[], tracked = "t") => seenState({ tracked, untracked }, ["logs/", "notes.txt"]);
  const opened = seen([found("logs/a.log", "1"), found("new.ts", "1"), found("notes.txt", "1")]);

  assert.equal(seen([found("logs/a.log", "2"), found("new.ts", "1"), found("notes.txt", "2")]), opened);
  assert.notEqual(seen([found("logs/a.log", "1"), found("new.ts", "2"), found("notes.txt", "1")]), opened);
  assert.notEqual(seen([found("logs/a.log", "1"), found("new.ts", "1"), found("notes.txt", "1")], "u"), opened);
  // The ignored folder was empty when the repository was read.
  assert.equal(seen([found("logs/c.log", "1")]), seen([]));
});

test("a rule for a folder that holds what Git tracks does not hide a change either", () => {
  const state = (stamp: string) => ({ tracked: "t", untracked: [{ path: "src/new.ts", stamp, folders: [] }] });
  assert.notEqual(seenState(state("2"), ["src/"]), seenState(state("1"), ["src/"]));
});

test("a damaged record ignores nothing", () => {
  for (const damaged of ["{", '{"a":1}', "[1,null]", '""']) {
    const kept = store();
    kept.setItem('ignored:C:/a', damaged);
    // An empty rule would hide nothing, but a number would break the list.
    assert.deepEqual(loadIgnored(kept, "C:/a"), [], damaged);
  }
});

test("a rule saved for a folder that now holds what Git tracks hides nothing", () => {
  const { shown, hidden } = splitIgnored([{ path: "src/new.ts", untracked: true, folders: [] }], ["src/"]);
  assert.deepEqual(paths(shown), ["src/new.ts"]);
  assert.deepEqual(hidden, []);
});

test("an ignored file that is open is found again after another reading", () => {
  const moved = { path: "new-name.ts", untracked: false, old_path: "old-name.ts" };
  const files = [{ ...file("a.ts"), old_path: null }, { ...file("notes/n.txt"), old_path: null }, moved];
  const split = splitIgnored(files, ["notes/"]);
  // Out of the list, and still changed: it is not said to have no changes.
  assert.equal(reopened(split, "notes/n.txt")?.path, "notes/n.txt");
  assert.equal(reopened(split, "old-name.ts")?.path, "new-name.ts");
  assert.equal(reopened(split, "gone.ts"), undefined);
});
