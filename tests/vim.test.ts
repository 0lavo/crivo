import assert from "node:assert/strict";
import { test } from "node:test";
import { none, scroll, shownLines, vimKey, word, type Command, type Keys } from "../src/vim.ts";

/** The commands of the keys, one after the other; "-" for a key that is not Vim's. */
function typed(...keys: string[]) {
  let state: Keys = none;
  const commands: (Command | "-")[] = [];
  for (const key of keys) {
    const ctrl = key.length > 1 && key.startsWith("^");  // "^" alone is itself a key.
    const done = vimKey(state, ctrl ? key.slice(1) : key, ctrl);
    state = done?.keys ?? none;
    if (!done) commands.push("-");
    else if (done.command) commands.push(done.command);
  }
  return commands;
}

test("letters move, with a count before them", () => {
  assert.deepEqual(typed("j", "k", "h", "l"), [{ move: "down" }, { move: "up" }, { move: "left" }, { move: "right" }]);
  assert.deepEqual(typed("1", "0", "j"), [{ move: "down", count: 10 }]);
  assert.deepEqual(typed("w", "b", "e"), [{ move: "nextWord" }, { move: "lastWord" }, { move: "wordEnd" }]);
  assert.deepEqual(typed("0", "^", "$"), [{ move: "lineStart" }, { move: "lineText" }, { move: "lineEnd" }]);
  assert.deepEqual(typed("{", "}"), [{ move: "lastParagraph" }, { move: "nextParagraph" }]);
  assert.deepEqual(typed("^d", "^u"), [{ move: "halfDown" }, { move: "halfUp" }]);
});

test("gg and G go to an end of the file, or to the line counted", () => {
  assert.deepEqual(typed("g", "g", "G"), [{ move: "top" }, { move: "bottom" }]);
  assert.deepEqual(typed("4", "2", "G", "7", "g", "g"), [{ move: "top", count: 42 }, { move: "top", count: 7 }]);
  // Shift on its way to a capital loses nothing.
  assert.deepEqual(typed("5", "Shift", "G"), [{ move: "top", count: 5 }]);
});

test("selecting, copying, searching, blocks and files", () => {
  assert.deepEqual(typed("v", "V", "Escape"), [{ select: "chars" }, { select: "lines" }, { select: "none" }]);
  assert.deepEqual(typed("y", "/", "m", "J", "K"), ["copy", "find", "block", "next", "previous"].map((run) => ({ run })));
  assert.deepEqual(typed("]", "c", "[", "c"), [{ run: "nextBlock" }, { run: "previousBlock" }]);
});

// Left to the review: R, N, P, C, ".", "?" and every other Ctrl.
test("what is not Vim's is left alone, and ends what was half typed", () => {
  assert.deepEqual(typed("r", "n", "p", "c", ".", "?", "^a", "^f", "Enter"), Array(9).fill("-"));
  assert.deepEqual(typed("g", "r", "g"), ["-"]);
  assert.deepEqual(typed("3", "r", "j"), ["-", { move: "down" }]);
});

test("words are letters and digits together, or signs together", () => {
  const text = "const a = foo.bar(1);\n  next";
  const walk = (motion: Parameters<typeof word>[2], from: number, times: number) => {
    const places = [];
    for (let at = from, i = 0; i < times; i++) places.push((at = word(text, at, motion)));
    return places;
  };
  assert.deepEqual(walk("nextWord", 0, 5), [6, 8, 10, 13, 14]);
  assert.deepEqual(walk("lastWord", 14, 3), [13, 10, 8]);
  assert.deepEqual(walk("wordEnd", 0, 3), [4, 6, 8]);
  assert.equal(word(text, text.length - 1, "nextWord"), text.length);
  assert.equal(word(text, 0, "lastWord"), 0);
});

test("on a page a motion is Vim's even when nothing scrolls: \"b\" must not mark a block", () => {
  const page = { scrollTop: 100, scrollHeight: 900, clientHeight: 200 };
  assert.equal(scroll({ move: "lastWord" }, page), true);
  assert.equal(page.scrollTop, 100);
  scroll({ move: "down", count: 2 }, page);
  assert.equal(page.scrollTop, 220);
  scroll({ move: "halfUp" }, page);
  assert.equal(page.scrollTop, 120);
  scroll({ move: "bottom" }, page);
  assert.equal(page.scrollTop, 900);
  scroll({ move: "top" }, page);
  assert.equal(page.scrollTop, 0);
  assert.equal(scroll({ select: "lines" }, page), false);
});

// Lines "a" to "e" on screen; "old one" and "old two" were removed above "c", "old end" at the end.
const diffed = () =>
  shownLines(["a", "b b", "c", "", "e"], ["a", "b b", "old one", "old two", "c", "", "e", "old end"], [
    { fromA: 2, toA: 4, fromB: 2 },
    { fromA: 7, toA: 8, fromB: 5 },
  ]);

/** Where each motion lands, one after the other, as "new 3:0" or "old 4:2" (line and column). */
function walk(shown: ReturnType<typeof diffed>, line: number, ...moves: [Parameters<ReturnType<typeof diffed>["go"]>[1], number?][]) {
  let at = shown.at(line, 0);
  return moves.map(([move, count]) => {
    at = shown.go(at, move, { count });
    const { line, column, block } = shown.place(at);
    return `${block === undefined ? "new" : "old"} ${line}:${column}`;
  });
}

test("j and k go through the removed lines, into them and out of them", () => {
  assert.deepEqual(walk(diffed(), 2, ["down"], ["down"], ["down"], ["up"]), ["old 3:0", "old 4:0", "new 3:0", "old 4:0"]);
  assert.deepEqual(walk(diffed(), 1, ["down", 3]), ["old 4:0"]);
  // The ones removed at the end of the file.
  assert.deepEqual(walk(diffed(), 5, ["down"], ["down"]), ["old 8:0", "old 8:0"]);
});

test("every other motion also reads the removed lines", () => {
  assert.deepEqual(walk(diffed(), 2, ["down"], ["nextWord"], ["lineEnd"], ["lineStart"], ["right", 2]), [
    "old 3:0", "old 3:4", "old 3:7", "old 3:0", "old 3:2",
  ]);
  assert.deepEqual(walk(diffed(), 3, ["lastWord"]), ["old 4:4"]);
  assert.deepEqual(walk(diffed(), 1, ["bottom"], ["top"]), ["old 8:0", "new 1:0"]);
  // "4G" is line 4 of the file as it is now, whatever was removed above it.
  assert.deepEqual(walk(diffed(), 1, ["top", 4], ["lastParagraph"]), ["new 4:0", "new 1:0"]);
});

test("a deleted file is all removed lines", () => {
  const gone = shownLines([], ["x", "y"], [{ fromA: 0, toA: 2, fromB: 0 }]);
  assert.deepEqual(gone.place(gone.go(0, "down")), { line: 2, column: 0, block: 0 });
});

test("a selection begun on removed lines is held between the ends of their block", () => {
  const shown = diffed();
  const { from, to } = shown.block(0);
  assert.equal(shown.text.sliceString(from, to), "old one\nold two");
});

test("held in a block, a motion that would leave it stops at its first or last line", () => {
  const shown = diffed();
  const inside = (line: number, column: number, move: "down" | "up" | "bottom", count?: number) => {
    const from = shown.text.line(line).from + column;
    const { line: old, column: at } = shown.place(shown.go(from, move, { count, block: 0 }));
    return `${old}:${at}`;
  };
  // Rows 3 and 4 of what is drawn are the removed lines 3 and 4.
  assert.equal(inside(3, 2, "down", 9), "4:2");
  assert.equal(inside(4, 2, "up", 9), "3:2");
  assert.equal(inside(4, 2, "down"), "4:2");
  assert.equal(inside(3, 0, "bottom"), "4:7");
});
