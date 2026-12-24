import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { watch } from "../src/watch.ts";

/** A watch over a fake repository, with the clock in the test's hands. */
function watched(t: TestContext) {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const seen = { checks: 0, notices: 0 };
  const repository = { state: "as opened", minimised: false };
  const options = {
    baseline: "as opened",
    state: async () => {
      seen.checks++;
      return repository.state;
    },
    paused: async () => repository.minimised,
    changed: () => void seen.notices++,
  };
  /** Lets `seconds` go by, one at a time, and what they started finish. */
  const pass = async (seconds: number) => {
    for (let second = 0; second < seconds; second++) {
      t.mock.timers.tick(1000);
      await new Promise(setImmediate);
    }
  };
  return { seen, repository, options, pass };
}

test("checks every 5 seconds and says once that something changed", async (t) => {
  const { seen, repository, options, pass } = watched(t);
  watch(options);

  await pass(10);
  assert.deepEqual(seen, { checks: 2, notices: 0 });

  repository.state = "edited";
  await pass(20);
  assert.deepEqual(seen, { checks: 3, notices: 1 });
});
