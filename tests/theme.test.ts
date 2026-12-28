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

test("Grain is the accent when none was chosen, also for who already uses the app", () => {
  held.theme = "light";
  assert.equal(loadAccent(), "grain");
  held.accent = "purple";
  assert.equal(loadAccent(), "grain");
});

test("the accent chosen holds at once, is kept, and the theme does not change it", () => {
  applyAccent("mint");
  assert.equal(dataset.accent, "mint");
  applyTheme("light");
  assert.equal(loadAccent(), "mint");
  assert.equal(dataset.accent, "mint");
});
