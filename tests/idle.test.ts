import assert from "node:assert/strict";
import { test } from "node:test";
import { idleCollector } from "../src/idle.ts";

test("collects only once the app has been still, and not again too soon", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"], now: 1_000_000 });
  let collected = 0;
  const busy = idleCollector(() => collected++, 2000, 15000);
  const pass = (ms: number) => t.mock.timers.tick(ms);

  // Nothing happened: nothing to collect.
  pass(60_000);
  assert.equal(collected, 0);

  // Never in the middle of it: each sign of life starts the wait again.
  for (let i = 0; i < 10; i++) {
    busy();
    pass(1999);
  }
  assert.equal(collected, 0);
  pass(1);
  assert.equal(collected, 1);
  pass(60_000);
  assert.equal(collected, 1);

  // Still again soon after a collection: it waits until the gap has passed.
  busy();
  pass(2000);
  assert.equal(collected, 2);
  busy();
  pass(14_999);
  assert.equal(collected, 2);
  pass(1);
  assert.equal(collected, 3);
});
