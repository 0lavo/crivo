import assert from "node:assert/strict";
import { test } from "node:test";
import { loadLook, lookStyles, saveLook, stepSize, usual } from "../src/look.ts";

function storage(kept: string | null = null) {
  return { getItem: () => kept, setItem: (_: string, value: string) => void (kept = value) };
}

test("what was chosen is kept, and anything else is the usual", () => {
  assert.deepEqual(loadLook(storage()), usual);
  const kept = storage();
  saveLook(kept, { size: 150, width: "full", font: "serif" });
  assert.deepEqual(loadLook(kept), { size: 150, width: "full", font: "serif" });
  const spoilt = JSON.stringify({ size: 95, width: "huge", font: "serif" });
  assert.deepEqual(loadLook(storage(spoilt)), { ...usual, font: "serif" });
  for (const bad of ["not JSON", "null", "7"]) assert.deepEqual(loadLook(storage(bad)), usual);
});

test("the size goes one step at a time, and stops at the ends", () => {
  assert.equal(stepSize(100, 1), 110);
  assert.equal(stepSize(100, -1), 90);
  assert.equal(stepSize(200, 1), 200);
  assert.equal(stepSize(70, -1), 70);
});

test("a choice is told to the page as CSS", () => {
  const styles = lookStyles({ size: 150, width: "full", font: "sans" });
  assert.equal(styles["--text-zoom"], "1.5");
  assert.equal(styles["--text-width"], "none");
  assert.match(styles["--text-font"], /Segoe UI/);
  assert.match(lookStyles({ ...usual, font: "serif" })["--text-font"], /Source Serif 4/);
  // The column grows with the letters, so that a line holds as many.
  assert.equal(lookStyles({ ...usual, width: "narrow" })["--text-width"], "720px");
  assert.equal(lookStyles({ ...usual, size: 150 })["--text-width"], "1500px");
});
