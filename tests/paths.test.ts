import assert from "node:assert/strict";
import { test } from "node:test";
import { findPaths, nameParts, droppedText } from "../src/paths.ts";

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

test("brackets in a name, a space in the folder and an @ before it do not hide the file", () => {
  const app = "C:/dev/my app";
  const files = ["src/routes/[id]/+page.svelte", "app/(auth)/login.tsx", "src/a.ts"];
  const named = (line: string) => findPaths(line, app, files).map(({ from, to }) => line.slice(from, to));
  assert.deepEqual(named("Update(src/routes/[id]/+page.svelte)"), ["src/routes/[id]/+page.svelte"]);
  assert.deepEqual(named("Edited app/(auth)/login.tsx, then [src/a.ts]"), ["app/(auth)/login.tsx", "src/a.ts"]);
  assert.deepEqual(named("Wrote C:\\dev\\my app\\src\\a.ts:3."), ["C:\\dev\\my app\\src\\a.ts"]);
  assert.deepEqual(named("@src/a.ts"), ["src/a.ts"]);
});

test("punctuation that ends a sentence is not part of the name", () => {
  assert.deepEqual(found("edit server.ts?"), [["server.ts", "server.ts"]]);
  assert.deepEqual(found("Done: src/server.ts!"), [["src/server.ts", "src/server.ts"]]);
  assert.deepEqual(found("then src/server.ts… and server.ts:3?"), [
    ["src/server.ts", "src/server.ts"],
    ["server.ts", "server.ts"],
  ]);
});

test("a long name can break after a folder, and never inside its extension", () => {
  assert.deepEqual(nameParts("src/cart/cart.test.ts"), { folders: ["src/", "cart/"], stem: "cart.test", extension: ".ts" });
  assert.deepEqual(nameParts(".gitignore"), { folders: [], stem: ".gitignore", extension: "" });
  assert.deepEqual(nameParts("docs/LICENSE"), { folders: ["docs/"], stem: "LICENSE", extension: "" });
});

// As Windows Terminal writes them, which is what Claude Code and PowerShell read.
test("what is dropped on a terminal is typed as paths, quoted where a space or a mark would split them", () => {
  assert.equal(droppedText(["C:\\docs\\plan.md"]), "C:\\docs\\plan.md ");
  assert.equal(droppedText(["C:\\Users\\x\\Downloads\\prompt(1).md"]), '"C:\\Users\\x\\Downloads\\prompt(1).md" ');
  assert.equal(droppedText(["C:\\a b.txt", "C:\\ação\\c.ts"]), '"C:\\a b.txt" C:\\ação\\c.ts ');
});

// PowerShell runs `$(…)` between double quotes, and takes the curly ones for quotes too.
test("a name that PowerShell would read as a command is typed between single quotes", () => {
  assert.equal(droppedText(["C:\\x\\a$(calc).txt"]), "'C:\\x\\a$(calc).txt' ");
  assert.equal(droppedText(["C:\\x\\a`b's.txt"]), "'C:\\x\\a`b''s.txt' ");
  assert.equal(droppedText(["C:\\x\\a\u201d;calc;\u2019.txt"]), "'C:\\x\\a\u201d;calc;\u2019\u2019.txt' ");
  assert.equal(droppedText(["C:\\x\\a#b.txt"]), '"C:\\x\\a#b.txt" ');
});
