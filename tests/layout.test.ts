import assert from "node:assert/strict";
import { test } from "node:test";
import { clampDivide, defaultDivide, loadDivide, loadView, saveDivide, saveView, startedIn } from "../src/layout.ts";

const storage = () => {
  const data = new Map<string, string>();
  return {
    getItem: (key: string) => data.get(key) ?? null,
    removeItem: (key: string) => void data.delete(key),
    setItem: (key: string, value: string) => void data.set(key, value),
  };
};

test("the view is kept, and both sides show until one is chosen", () => {
  const kept = storage();
  assert.equal(loadView(kept), "both");
  saveView(kept, "changes");
  assert.equal(loadView(kept), "changes");
  kept.setItem("view", "sideways");
  assert.equal(loadView(kept), "both");
});

test("the divider stays between 20% and 78%, and is kept", () => {
  assert.deepEqual([clampDivide(5), clampDivide(50), clampDivide(99)], [20, 50, 78]);
  const kept = storage();
  assert.equal(loadDivide(kept), null);
  saveDivide(kept, 63);
  assert.equal(loadDivide(kept), 63);
  saveDivide(kept, null);
  assert.equal(loadDivide(kept), null);
  kept.setItem("divide", "nonsense");
  assert.equal(loadDivide(kept), null);
  kept.setItem("divide", "95");
  assert.equal(loadDivide(kept), 78);
});

test("until it is moved, the agent has more room while there is nothing to read", () => {
  assert.deepEqual([defaultDivide(false), defaultDivide(true)], [60, 33]);
});

test("an agent starts only in the folder where it is shown", () => {
  // Open A with both sides, hide the agent, open B and go back to A.
  let started = startedIn("", "A", "both");
  assert.equal(started, "A");
  started = startedIn(started, "A", "changes");
  assert.equal(started, "A", "hidden, it goes on");
  started = startedIn(started, "B", "changes");
  assert.equal(started, "");
  assert.equal(startedIn(started, "A", "changes"), "");
  assert.equal(startedIn("", "B", "agent"), "B");
});
