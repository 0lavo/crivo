import assert from "node:assert/strict";
import { test } from "node:test";
import { sortByPath, startsClosed, showsByItself } from "../src/files.ts";

test("files are listed in alphabetical order, ignoring case and accents", () => {
  const files = ["zebra.txt", "README.md", "árvore.txt", "docs/b.md", "Cargo.toml"].map((path) => ({ path }));

  assert.deepEqual(
    sortByPath(files).map((file) => file.path),
    ["árvore.txt", "Cargo.toml", "docs/b.md", "README.md", "zebra.txt"],
  );
});

test("starts a lockfile closed, wherever it is and however little changed", () => {
  const lockfiles = [
    "package-lock.json",
    "pnpm-lock.yaml",
    "yarn.lock",
    "Cargo.lock",
    "composer.lock",
    "go.sum",
    "packages.lock.json",
  ];
  for (const name of lockfiles) {
    assert.equal(startsClosed(name, 1), true, name);
    assert.equal(startsClosed(`app/web/${name}`, 1), true, name);
  }
  for (const path of ["package.json", "go.mod", "my-yarn.lock", "yarn.lock/readme.md"]) {
    assert.equal(startsClosed(path, 1), false, path);
  }
});

test("starts closed a file with more than 1000 changed lines", () => {
  assert.equal(startsClosed("src/a.ts", 1000), false);
  assert.equal(startsClosed("src/a.ts", 1001), true);
});

test("what arrives shows by itself only with no changes and no file being read", () => {
  const file = { path: "a.ts" };
  assert.equal(showsByItself(0, undefined), true);
  // The plan alone is not a change: the first files still arrive by themselves.
  assert.equal(showsByItself(0, "plan"), true);
  // A search result is open and being read.
  assert.equal(showsByItself(0, file), false);
  assert.equal(showsByItself(2, undefined), false);
  assert.equal(showsByItself(2, "plan"), false);
});

test("a Plan that was rewritten while being read waits for Refresh", () => {
  assert.equal(showsByItself(0, "plan", true), false);
  // Not on screen: nothing of it is being read.
  assert.equal(showsByItself(0, undefined, true), true);
});

// Closed, there is no editor to draw the box in: it would be out of sight, and Escape would drop it.
test("a file with a half-written Comment does not start closed", () => {
  assert.equal(startsClosed("yarn.lock", 1, true), false);
  assert.equal(startsClosed("src/a.ts", 1001, true), false);
});
