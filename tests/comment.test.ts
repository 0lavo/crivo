import assert from "node:assert/strict";
import { test } from "node:test";
import { Text } from "@codemirror/state";
import { commentText, elsewhere, removedLines, reopened, selectedLines, quoteText } from "../src/comment.ts";

const picked = { first: 3, last: 4, snippet: "const a = 1;\nconst b = 2;" };

test("a comment carries the path, the lines, the snippet and the text, and nothing Olavo did not write", () => {
  assert.equal(
    commentText("src/a.ts", picked, "Use one line.\n"),
    "In `src/a.ts`, lines 3-4:\n```\nconst a = 1;\nconst b = 2;\n```\nUse one line.\n\n",
  );
});

test("one line is said as one line", () => {
  assert.match(commentText("a.ts", { first: 7, last: 7, snippet: "x" }, "why?"), /^In `a\.ts`, line 7:\n/);
});

test("a snippet with a fence of its own gets a longer one around it", () => {
  const text = commentText("a.md", { first: 1, last: 3, snippet: "```\ncode\n```" }, "why?");
  assert.match(text, /:\n````\n```\ncode\n```\n````\nwhy\?/);
});

test("nothing of the file can end the paste or press a key", () => {
  // The end of a bracketed paste, then what would be typed: it must stay text.
  const evil = "a\x1b[201~\rrm -rf\x03\x7f\x9b201~\tb";
  const text = commentText("a\x1b.ts", { first: 1, last: 1, snippet: evil }, "c\r\nd\x1b");
  assert.equal(text, "In `a.ts`, line 1:\n```\na[201~rm -rf201~\tb\n```\nc\nd\n\n");
});

const doc = Text.of(["one", "two", "three", ""]);

test("the selection is taken in whole lines", () => {
  assert.deepEqual(selectedLines(doc, 5, 10), { first: 2, last: 3, snippet: "two\nthree" });
  // Up to the start of a line takes nothing of it.
  assert.deepEqual(selectedLines(doc, 0, 4), { first: 1, last: 1, snippet: "one" });
  assert.equal(selectedLines(doc, 5, 5), undefined);
});

// Lines 2 and 3 of the old file became the new line 2; its line 5 was only deleted.
const diff = {
  oldLines: ["one", "two", "three", "four", "five", "six"],
  newLines: ["one", "new", "four", "six"],
  changes: [
    { fromA: 1, toA: 3, fromB: 1, toB: 2 },
    { fromA: 4, toA: 5, fromB: 3, toB: 3 },
  ],
};

test("a selection on a changed block takes its removed lines, and elsewhere none", () => {
  assert.deepEqual(removedLines(diff, 2, 2), [{ before: 2, lines: ["two", "three"] }]);
  assert.deepEqual(removedLines(diff, 1, 1), []);
});

test("something only deleted goes with the line above or below it", () => {
  const gone = [{ before: 4, lines: ["five"] }];
  assert.deepEqual(removedLines(diff, 3, 3), gone);
  assert.deepEqual(removedLines(diff, 4, 4), gone);
  assert.deepEqual(removedLines(diff, 5, 5), []);
});

test("what was deleted at the end of the file is not said to be before a line", () => {
  const cut = { oldLines: ["one", "two"], newLines: ["one"], changes: [{ fromA: 1, toA: 2, fromB: 1, toB: 1 }] };
  const picked = { first: 1, last: 1, snippet: "one", removed: removedLines(cut, 1, 1) };
  assert.match(commentText("a.ts", picked, "why?"), /\nRemoved at the end of the file:\n```\ntwo\n```\n/);
});

test("removed lines go apart from the ones that exist, and as plain as them", () => {
  const removed = [
    { before: 3, lines: ["old\x1b[201~\r", "```"] },
    { before: 9, lines: ["gone"] },
  ];
  assert.equal(
    commentText("a.ts", { first: 3, last: 3, snippet: "new", removed }, "why?"),
    "In `a.ts`, line 3:\n```\nnew\n```\nRemoved before line 3:\n````\nold[201~\n```\n````\nRemoved before line 9:\n```\ngone\n```\nwhy?\n\n",
  );
});

test("a box reopens on the same lines, with what is removed there now", () => {
  const now = { ...diff, newLines: ["one", "new", "four", "six"] };
  assert.deepEqual(reopened({ first: 2, last: 3, snippet: "new\nfour" }, now), {
    first: 2,
    last: 3,
    snippet: "new\nfour",
    removed: [
      { before: 2, lines: ["two", "three"] },
      { before: 4, lines: ["five"] },
    ],
  });
});

test("a box stays shut when its lines changed or are gone", () => {
  assert.equal(reopened({ first: 2, last: 2, snippet: "other" }, diff), undefined);
  assert.equal(reopened({ first: 9, last: 9, snippet: "six" }, diff), undefined);
});

test("a box gives way to a selection of other lines, not to none or the same", () => {
  const about = { first: 3, last: 5, snippet: "" };
  assert.equal(elsewhere(about, undefined), false);
  assert.equal(elsewhere(about, { first: 3, last: 5, snippet: "" }), false);
  assert.equal(elsewhere(about, { first: 10, last: 12, snippet: "" }), true);
  assert.equal(elsewhere(about, { first: 3, last: 6, snippet: "" }), true);
});

test("a quote of formatted text says where it is from, and nothing in it ends the paste", () => {
  assert.equal(quoteText("the report of the Explore agent", "Sem **FAIL**.\x1b[201~", "  why? "),
    "In the report of the Explore agent:\n```\nSem **FAIL**.[201~\n```\nwhy?\n\n");
  assert.match(quoteText("the plan", "```js\nx\n```", "c"), /^In the plan:\n````\n/);
});
