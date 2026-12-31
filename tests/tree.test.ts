import assert from "node:assert/strict";
import { test } from "node:test";
import { move, rows } from "../src/tree.ts";

const entry = (name: string, folder = false, extra = {}) => ({ name, folder, gitignored: false, outside: false, ...extra });
/** As read from disk: the root and the folders that were opened, in no order. */
const folders = new Map([
  ["", [entry("README.md"), entry("Zoo", true), entry("docs", true), entry("src", true)]],
  ["src/", [entry("b.ts"), entry("a", true), entry("a.ts")]],
  ["src/a/", [entry("deep.ts")]],
]);
const shown = (open: string[]) => rows(folders, new Set(open)).map((row) => "  ".repeat(row.depth) + row.name);

test("folders come first, each closed until it is opened", () => {
  assert.deepEqual(shown([]), ["docs", "src", "Zoo", "README.md"]);
});

test("an open folder shows what it holds, folders first", () => {
  assert.deepEqual(shown(["src/", "src/a/"]), ["docs", "src", "  a", "    deep.ts", "  a.ts", "  b.ts", "Zoo", "README.md"]);
});

test("the arrows move in the tree, open and close folders and go back to the folder", () => {
  const list = rows(folders, new Set(["src/"]));
  const press = (at: string, key: string) => move(list, at, key);

  assert.deepEqual(press("docs/", "ArrowDown"), { focus: "src/" });
  assert.deepEqual(press("src/", "ArrowUp"), { focus: "docs/" });
  assert.deepEqual(press("docs/", "ArrowUp"), { focus: "docs/" });
  assert.deepEqual(press("docs/", "End"), { focus: "README.md" });
  assert.deepEqual(press("README.md", "Home"), { focus: "docs/" });
  assert.deepEqual(press("docs/", "ArrowRight"), { focus: "docs/", toggle: "docs/" });
  assert.deepEqual(press("src/", "ArrowRight"), { focus: "src/a/" });
  assert.deepEqual(press("src/", "ArrowLeft"), { focus: "src/", toggle: "src/" });
  assert.deepEqual(press("src/b.ts", "ArrowLeft"), { focus: "src/" });
  assert.deepEqual(press("README.md", "ArrowLeft"), { focus: "README.md" });
  assert.equal(press("docs/", "j"), undefined);
});

test("a changed file is marked, and so is each folder that holds one", () => {
  const changed = new Map([["src/a/deep.ts", "changed"], ["README.md", "new"], ["gone/away.ts", "deleted"]]);
  const marked = rows(folders, new Set(["src/"]), changed).map((row) => `${row.path} ${row.change ?? "-"}`);

  assert.deepEqual(marked, [
    "docs/ -",
    "src/ changed",
    "src/a/ changed",
    "src/a.ts -",
    "src/b.ts -",
    "Zoo/ -",
    "README.md new",
  ]);
});

test("what a gitignored folder holds is gitignored, and a link that leads outside does not open", () => {
  const disk = new Map([
    ["", [entry("build", true, { gitignored: true }), entry("door", true, { outside: true })]],
    ["build/", [entry("out.js")]],
    ["door/", [entry("secret.txt")]],
  ]);
  const said = rows(disk, new Set(["build/", "door/"])).map(
    (row) => `${row.path}${row.folder ? " folder" : ""}${row.gitignored ? " gitignored" : ""}${row.outside ? " outside" : ""}`,
  );

  assert.deepEqual(said, ["build/ folder gitignored", "build/out.js gitignored", "door outside"]);
});
