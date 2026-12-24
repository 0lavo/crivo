import assert from "node:assert/strict";
import { test } from "node:test";
import { sortByPath, startsClosed } from "../src/files.ts";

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
