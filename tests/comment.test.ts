import assert from "node:assert/strict";
import { test } from "node:test";
import { Text } from "@codemirror/state";
import { commentText, selectedLines } from "../src/comment.ts";

const picked = { first: 3, last: 4, snippet: "const a = 1;\nconst b = 2;" };

test("a comment carries the path, the lines, the snippet, the text and what is asked", () => {
  assert.equal(
    commentText("src/a.ts", picked, "Use one line.\n"),
    "In `src/a.ts`, lines 3-4:\n```\nconst a = 1;\nconst b = 2;\n```\nUse one line.\nChange only this part.\n\n",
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
  assert.equal(text, "In `a.ts`, line 1:\n```\na[201~rm -rf201~\tb\n```\nc\nd\nChange only this part.\n\n");
});

const doc = Text.of(["one", "two", "three", ""]);

test("the selection is taken in whole lines", () => {
  assert.deepEqual(selectedLines(doc, 5, 10), { first: 2, last: 3, snippet: "two\nthree" });
  // Up to the start of a line takes nothing of it.
  assert.deepEqual(selectedLines(doc, 0, 4), { first: 1, last: 1, snippet: "one" });
  assert.equal(selectedLines(doc, 5, 5), undefined);
});
