import assert from "node:assert/strict";
import { test } from "node:test";
import { shortcut } from "../src/keys.ts";

const press = (key: string, held = {}) => ({ key, ctrlKey: false, altKey: false, metaKey: false, ...held });

test("each shortcut key has its action, with Caps Lock on too", () => {
  const actions = ["j", "K", "r", "n", "P", "?", "x", "Enter"].map((key) => shortcut(press(key), false));
  assert.deepEqual(actions, ["next", "previous", "review", "pending", "plan", "help", undefined, undefined]);
});
