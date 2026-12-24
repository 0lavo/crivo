import assert from "node:assert/strict";
import { test } from "node:test";
import { sortByPath } from "../src/files.ts";

test("files are listed in alphabetical order, ignoring case and accents", () => {
  const files = ["zebra.txt", "README.md", "árvore.txt", "docs/b.md", "Cargo.toml"].map((path) => ({ path }));

  assert.deepEqual(
    sortByPath(files).map((file) => file.path),
    ["árvore.txt", "Cargo.toml", "docs/b.md", "README.md", "zebra.txt"],
  );
});
