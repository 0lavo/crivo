import assert from "node:assert/strict";
import { test } from "node:test";
import { currentSection, inSight } from "../src/outline.ts";

// Where each heading is, from the top of what is seen of the page.
test("the section being read is the last one whose heading reached the top", () => {
  assert.equal(currentSection([20, 500, 900], false), 0);
  assert.equal(currentSection([-600, 30, 900], false), 1);
  assert.equal(currentSection([-900, -400, -20], false), 2);
});

test("above the first heading it is still the first", () => {
  assert.equal(currentSection([200, 700], false), 0);
});

test("at the end of the page it is the last, whose heading cannot reach the top", () => {
  assert.equal(currentSection([-900, 10, 600], true), 2);
});

// A list 500 high, scrolled by 100, with items 22 high.
test("the list follows the section being read, and moves no more than it has to", () => {
  assert.equal(inSight(100, 500, 300, 22), 100);
  assert.equal(inSight(100, 500, 44, 22), 44);
  assert.equal(inSight(100, 500, 880, 22), 402);
});
