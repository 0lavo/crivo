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
      // What an answer given just now leads to happens before the clock moves.
      await new Promise(setImmediate);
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

test("a slow check is not joined by another", async (t) => {
  const { options, pass } = watched(t);
  let started = 0;
  const answer: ((state: string) => void)[] = [];
  watch({ ...options, state: () => new Promise((done) => (started++, answer.push(done))) });

  await pass(30);
  assert.equal(started, 1);

  // Five seconds after it answers, the next one.
  answer[0]("as opened");
  await pass(5);
  assert.equal(started, 2);
});

test("asks nothing while the window is minimised", async (t) => {
  const { seen, repository, options, pass } = watched(t);
  repository.minimised = true;
  repository.state = "edited";
  watch(options);

  await pass(30);
  assert.deepEqual(seen, { checks: 0, notices: 0 });

  repository.minimised = false;
  await pass(5);
  assert.deepEqual(seen, { checks: 1, notices: 1 });
});

test("a check that fails is tried again", async (t) => {
  const { seen, options, pass } = watched(t);
  let fails = true;
  watch({
    ...options,
    state: async () => {
      if (fails) throw new Error("the index is locked");
      return "edited";
    },
  });

  await pass(10);
  fails = false;
  await pass(5);
  assert.equal(seen.notices, 1);
});

test("says nothing after it is stopped, even with a check under way", async (t) => {
  const { seen, options, pass } = watched(t);
  const answer: ((state: string) => void)[] = [];
  const stop = watch({ ...options, state: () => new Promise((done) => void answer.push(done)) });
  await pass(5);

  stop();
  answer[0]("edited");
  await pass(30);
  assert.deepEqual([seen.notices, answer.length], [0, 1]);
});
