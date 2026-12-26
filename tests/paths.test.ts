import assert from "node:assert/strict";
import { test } from "node:test";
import { findPaths } from "../src/paths.ts";

const root = "C:/dev/pantry";
const changed = ["src/server.ts", "server.ts", "src/items/routes.ts"];
const found = (line: string) => findPaths(line, root, changed).map(({ from, to, path }) => [line.slice(from, to), path]);

test("a changed file named in a line of the terminal, with either separator", () => {
  assert.deepEqual(found("Edited  src/server.ts  +2"), [["src/server.ts", "src/server.ts"]]);
  assert.deepEqual(found("⏺ Update(src\\items\\routes.ts) and server.ts."), [
    ["src\\items\\routes.ts", "src/items/routes.ts"],
    ["server.ts", "server.ts"],
  ]);
});

test("the whole path of a file inside the folder counts, whatever its case", () => {
  assert.deepEqual(found("Wrote c:\\dev\\Pantry\\src\\server.ts:12"), [["c:\\dev\\Pantry\\src\\server.ts", "src/server.ts"]]);
  assert.deepEqual(found("see ./src/server.ts"), [["./src/server.ts", "src/server.ts"]]);
});

test("part of another path is not the file", () => {
  assert.deepEqual(found("other/src/server.ts src/server.tsx mysrc/server.ts C:\\dev\\else\\server.ts"), []);
});
