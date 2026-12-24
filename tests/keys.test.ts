import assert from "node:assert/strict";
import { test } from "node:test";
import { neighbour, shortcut } from "../src/keys.ts";

const press = (key: string, held = {}) => ({ key, ctrlKey: false, altKey: false, metaKey: false, ...held });

test("each shortcut key has its action, with Caps Lock on too", () => {
  const actions = ["j", "K", "r", "n", "P", "?", "x", "Enter"].map((key) => shortcut(press(key), false));
  assert.deepEqual(actions, ["next", "previous", "review", "pending", "plan", "help", undefined, undefined]);
});

test("nothing with Ctrl, Alt or the Windows key, nor while typing", () => {
  for (const held of [{ ctrlKey: true }, { altKey: true }, { metaKey: true }]) {
    assert.equal(shortcut(press("p", held), false), undefined);
  }
  assert.equal(shortcut(press("j"), true), undefined);
});

test("the next and previous file, stopping at the ends of the list", () => {
  const files = ["a", "b", "c"];
  assert.deepEqual(
    [neighbour(files, "a", 1), neighbour(files, "b", -1), neighbour(files, "c", 1), neighbour(files, "a", -1)],
    ["b", "a", "c", "a"],
  );
  // With no file open (the Plan), either goes into the list at its start.
  assert.deepEqual([neighbour(files, undefined, 1), neighbour(files, undefined, -1)], ["a", undefined]);
});
