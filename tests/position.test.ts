import assert from "node:assert/strict";
import { test } from "node:test";
import { sameLine } from "../src/position.ts";

test("a line keeps its place in the text when lines come in above it", () => {
  assert.equal(sameLine("a\nb\nc\n", "x\ny\na\nb\nc\n", 2), 4);
});

test("a deleted line gives the nearest one", () => {
  // "b" and "c" are gone: "d" took their place.
  assert.equal(sameLine("a\nb\nc\nd\n", "a\nd\n", 3), 2);
  // Nothing comes after "c": the last line is "a".
  assert.equal(sameLine("a\nb\nc", "a", 3), 1);
});

test("an edited line stays where the edit is", () => {
  assert.equal(sameLine("a\nb\nc\n", "new\na\nB\nc\n", 2), 3);
});

test("braces and blank lines that repeat do not mislead", () => {
  const before = "fn a() {\n}\n\nfn b() {\n}\n";
  const after = "fn zero() {\n}\n\nfn a() {\n}\n\nfn b() {\n}\n";
  // The "}" that closes b, then a itself.
  assert.equal(sameLine(before, after, 5), 8);
  assert.equal(sameLine(before, after, 1), 4);
});

test("a huge file rewritten from end to end does not stop the app", () => {
  const text = (name: string) => Array.from({ length: 20000 }, (_, i) => `${name} ${i}`).join("\n");
  const started = performance.now();
  const line = sameLine(text("old"), text("new"), 9000);
  // Unhelped, the comparison takes some 6 s.
  assert.ok(performance.now() - started < 2000);
  assert.ok(line >= 1 && line <= 20000);
});
