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
