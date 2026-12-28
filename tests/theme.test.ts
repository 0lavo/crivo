import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { applyAccent, applyTheme, loadAccent } from "../src/theme.ts";

/** The parts of the browser that the choice uses. */
let held: Record<string, string>;
let dataset: Record<string, string>;
Object.assign(globalThis, {
  localStorage: {
    getItem: (key: string) => held[key] ?? null,
    setItem: (key: string, value: string) => void (held[key] = value),
  },
  document: {
    documentElement: {
      get dataset() {
        return dataset;
      },
    },
  },
});
beforeEach(() => ((held = {}), (dataset = {})));

test("Light is the accent when none was chosen, also for who already uses the app", () => {
  held.theme = "light";
  assert.equal(loadAccent(), "light");
  held.accent = "grain";
  assert.equal(loadAccent(), "light");
});

test("the accent chosen holds at once, is kept, and the theme does not change it", () => {
  applyAccent("warm");
  assert.equal(dataset.accent, "warm");
  applyTheme("light");
  assert.equal(loadAccent(), "warm");
  assert.equal(dataset.accent, "warm");
});
