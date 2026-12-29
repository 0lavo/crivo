import assert from "node:assert/strict";
import { test } from "node:test";
import { afterReview, boxOrder, escapes, forCrivo, neighbour, nextPending, shortcut, underList } from "../src/keys.ts";

const press = (key: string, held = {}) => ({ key, ctrlKey: false, altKey: false, metaKey: false, ...held });

test("each shortcut key has its action, with Caps Lock on too", () => {
  const actions = ["j", "K", "r", "n", "P", "?", "x", "Enter"].map((key) => shortcut(press(key), false));
  assert.deepEqual(actions, ["next", "previous", "review", "pending", "plan", "help", undefined, undefined]);
});

test("nothing with Ctrl, Alt or the Windows key, nor while typing", () => {
  for (const held of [{ ctrlKey: true }, { altKey: true }, { metaKey: true }]) {
    assert.equal(shortcut(press("p", held), false), undefined);
  }
  assert.equal(shortcut(press("j"), true), undefined);
});

test("the next and previous file, stopping at the ends of the list", () => {
  const files = ["a", "b", "c"];
  assert.deepEqual(
    [neighbour(files, "a", 1), neighbour(files, "b", -1), neighbour(files, "c", 1), neighbour(files, "a", -1)],
    ["b", "a", "c", "a"],
  );
  // With no file open (the Plan), either goes into the list at its start.
  assert.deepEqual([neighbour(files, undefined, 1), neighbour(files, undefined, -1)], ["a", undefined]);
});

test("the next file not reviewed goes round the end of the list", () => {
  const files = ["a", "b", "c", "d"];
  const reviewed = (done: string) => (file: string) => done.includes(file);
  assert.equal(nextPending(files, "a", reviewed("b")), "c");
  assert.equal(nextPending(files, "c", reviewed("d")), "a");
  // None but the open one, or none at all: stays.
  assert.equal(nextPending(files, "c", reviewed("abd")), undefined);
  assert.equal(nextPending(files, "c", reviewed("abcd")), undefined);
  // From the Plan, the first one not reviewed.
  assert.equal(nextPending(files, undefined, reviewed("a")), "b");
});

test("with a list open on top, nothing reaches what is under it, and Escape is left to close it", () => {
  const ctrl = { ctrlKey: true };
  const pressed = [press("r"), press("j"), press("a", ctrl), press("f", ctrl), press("?"), press("Escape"), press("Tab")];
  const asked = pressed.map((key) => underList(key));
  assert.deepEqual(asked, ["block", "block", "block", "block", "help", undefined, undefined]);
});

test("a key held down does not mark files that were never seen", () => {
  assert.equal(shortcut(press("r", { repeat: true }), false), undefined);
  // Moving through the list with the key held is fine.
  assert.equal(shortcut(press("j", { repeat: true }), false), "next");
});

test("Ctrl+F and Ctrl+Shift+F search, even from a text box", () => {
  assert.equal(shortcut(press("f", { ctrlKey: true }), true), "find");
  assert.equal(shortcut(press("F", { ctrlKey: true, shiftKey: true }), false), "search");
  // Without Ctrl it is just a letter, and with Alt it is someone else's.
  assert.equal(shortcut(press("f"), false), undefined);
  assert.equal(shortcut(press("f", { ctrlKey: true, altKey: true }), false), undefined);
});

test("the keys of the blocks, and B held down marks only one", () => {
  const actions = [".", ",", "b", "B"].map((key) => shortcut(press(key), false));
  assert.deepEqual(actions, ["nextBlock", "previousBlock", "block", "block"]);
  assert.equal(shortcut(press("b", { repeat: true }), false), undefined);
  assert.equal(shortcut(press("."), true), undefined);
});

test("Ctrl+O opens a folder, also while typing", () => {
  const press = { key: "o", ctrlKey: true, altKey: false, metaKey: false };

  assert.equal(shortcut(press, false), "open");
  assert.equal(shortcut(press, true), "open");
  assert.equal(shortcut({ ...press, ctrlKey: false }, false), undefined);
});

test("what the footer offers: mark, the next file, or nothing left", () => {
  const files = ["a.ts", "b.ts", "src/c.ts"];
  const reviewed = (done: string[]) => (file: string) => done.includes(file);
  assert.deepEqual(afterReview(files, "a.ts", reviewed([])), { button: "Mark reviewed", next: "b.ts" });
  // Reviewed already: the button only moves on.
  assert.deepEqual(afterReview(files, "a.ts", reviewed(["a.ts"])), { button: "Next file", next: "b.ts" });
  // The only one left: there is nowhere to go after it.
  assert.deepEqual(afterReview(files, "b.ts", reviewed(["a.ts", "src/c.ts"])), { button: "Mark reviewed", next: undefined });
  assert.deepEqual(afterReview(files, "b.ts", reviewed(files)), { button: "All reviewed", next: undefined });
});

test("Ctrl+1, 2 and 3 choose the view and Alt+S leaves or enters the terminal, also while typing", () => {
  for (const typing of [false, true]) {
    assert.deepEqual(
      ["1", "2", "3"].map((key) => shortcut(press(key, { ctrlKey: true }), typing)),
      ["agentView", "bothViews", "changesView"],
    );
    assert.equal(shortcut(press("s", { altKey: true }), typing), "switch");
  }
  assert.equal(shortcut(press("1"), false), undefined);
});

test("in the terminal the keys are Claude Code's, but for the views and Alt+S", () => {
  const mine = (key: string, held = {}) => forCrivo(press(key, held));
  assert.equal(mine("s", { altKey: true }), true);
  // AltGr comes with Ctrl: it writes a letter. And F6 is Claude Code's again.
  assert.equal(mine("s", { altKey: true, ctrlKey: true }), false);
  assert.equal(mine("F6"), false);
  assert.equal(mine("2", { ctrlKey: true }), true);
  for (const [key, held] of [["f", { ctrlKey: true }], ["F", { ctrlKey: true, shiftKey: true }], ["o", { ctrlKey: true }], ["j", {}], ["?", {}], ["Escape", {}]] as const) {
    assert.equal(mine(key, held), false, key);
  }
});

test("C comments on the selection, but not while typing", () => {
  assert.equal(shortcut(press("c"), false), "comment");
  assert.equal(shortcut(press("c"), true), undefined);
  assert.equal(shortcut(press("c", { ctrlKey: true }), false), undefined);
});

// Escape and C act on the box of a report or of the changes: never on one that is out of sight.
test("a box out of sight is left alone, and the side with the keyboard goes first", () => {
  assert.deepEqual(boxOrder("changes", false), ["changes"]);
  assert.deepEqual(boxOrder("agent", false), ["report"]);
  assert.deepEqual(boxOrder("both", true), ["report", "changes"]);
  assert.deepEqual(boxOrder("both", false), ["changes", "report"]);
});

// Escape drops what was written: it must not reach a box the key was not meant for.
test("Escape closes only a box on the side with the keyboard, and none under a search or a question", () => {
  assert.equal(escapes("both", false, false), "changes");
  assert.equal(escapes("both", true, false), "report");
  assert.equal(escapes("agent", false, false), "report");
  assert.equal(escapes("both", false, true), undefined);
});
