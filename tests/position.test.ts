import assert from "node:assert/strict";
import { test } from "node:test";
import { sameLine } from "../src/position.ts";

test("a line keeps its place in the text when lines come in above it", () => {
  assert.equal(sameLine("a\nb\nc\n", "x\ny\na\nb\nc\n", 2), 4);
});
