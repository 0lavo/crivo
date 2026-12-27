import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { autoPlan, loadAutoPlan, planProblem, saveAutoPlan, type Changes } from "../src/autoplan.ts";
import { readPlan } from "../src/plan.ts";

const plan = (entries: string) => `---
branch: feat/x
---
## Plan
It.

## Diff map
${entries}`;

const changes = (text: string | null, ...paths: string[]): Changes => ({
  branch: "feat/x",
  plan: text,
  plan_unreadable: false,
  files: paths.map((path) => ({ path, untracked: false, folders: [] })),
});

test("asks nothing of a plan that is there and cannot be read", () => {
  assert.equal(planProblem({ ...changes(null, "a.ts"), plan_unreadable: true }, []), null);
});

test("says what is wrong with the plan of a request that changed files", () => {
  const said = [
    changes(null, "a.ts"),
    changes(plan("1. `a.ts`: it").replace("feat/x", "feat/old"), "a.ts"),
    changes("# Notes\n", "a.ts"),
    changes(plan("1. `a.ts`: it"), "a.ts", "src/b.ts", "c.ts"),
  ].map((what) => planProblem(what, []));

  const open = ' The open branch is "feat/x".';
  assert.deepEqual(said, [
    "There is no .crivo/revisao.md." + open,
    'The plan in .crivo/revisao.md is for the branch "feat/old".' + open,
    ".crivo/revisao.md is not in the expected format." + open,
    "The Diff map in .crivo/revisao.md does not name these changed files: src/b.ts, c.ts." + open,
  ]);
});

test("asks nothing when no file changed, or only ignored ones and the plan's own folder", () => {
  const untracked = (...paths: string[]) => paths.map((path) => ({ path, untracked: true, folders: path.startsWith("dist/") ? ["dist/"] : [] }));
  const request = (files: Changes["files"]) => ({ ...changes(null), files });

  assert.equal(planProblem(changes(null), []), null);
  assert.equal(planProblem(request(untracked(".crivo/revisao.md", ".crivo/.gitignore")), []), null);
  assert.equal(planProblem(request(untracked("dist/a.js", "notes.md")), ["dist/", "notes.md"]), null);
  // A file Git follows is not ignored by a rule.
  assert.notEqual(planProblem(changes(null, "notes.md"), ["notes.md"]), null);
});

test("names the first files of a long list, and how many more", () => {
  const paths = Array.from({ length: 23 }, (_, i) => `f${i}.ts`);
  const said = planProblem(changes(plan("1. `x.ts`: it"), ...paths), []);

  assert.match(said!, /: f0\.ts, .*, f19\.ts and 3 more\. /);
  assert.doesNotMatch(said!, /f20/);
});

/** A session with the automatic plan, and what each request of it changed. */
function session(files: string[] = ["a.ts"], text: string | null = null) {
  const seen: unknown[] = [];
  let request = 0;
  const hook = autoPlan(
    async () => ++request,
    async (before) => {
      seen.push(before);
      return changes(text, ...files);
    },
    () => [],
  );
  // `ask`: the hooks Claude Code waits on.
  const prompt = () => hook({ event: "UserPromptSubmit", ask: 1 });
  const stop = (running?: string[]) => hook({ event: "Stop", ask: 2, running });
  return { hook, prompt, stop, seen };
}

test("asks for the plan once per request", async () => {
  const { prompt, stop, seen } = session();

  assert.equal(await prompt(), null);
  assert.match((await stop())!, /There is no/);
  // Claude still did not write it: it goes on without.
  assert.equal(await stop(), null);
  assert.equal(await stop(), null);
  assert.deepEqual(seen, [1]);
  // The next request is another.
  await prompt();
  assert.match((await stop())!, /There is no/);
  assert.deepEqual(seen, [1, 2]);
});

test("waits for the subagents still at work, and then asks for all the request changed", async () => {
  const { prompt, stop, seen } = session();

  await prompt();
  assert.equal(await stop(["agent"]), null);
  // Claude Code is woken, or the person writes meanwhile: it is still the same request.
  await prompt();
  assert.match((await stop([]))!, /There is no/);
  assert.deepEqual(seen, [1]);
});

test("forgets a request that was interrupted or cut short by an error", async () => {
  for (const event of ["Interrupt", "StopFailure"]) {
    const { hook, prompt, stop, seen } = session();
    await prompt();
    await stop(["agent"]);
    await hook({ event });
    assert.equal(await stop(), null);
    // The next one starts from the files as they are then.
    await prompt();
    await stop();
    assert.deepEqual(seen, [2], event);
  }
});

test("asks nothing outside a Git repository, or with the option off", async () => {
  let read = 0;
  const outside = autoPlan(
    async () => Promise.reject(new Error("not a repository")),
    async () => (read++, changes(null, "a.ts")),
    () => [],
  );
  assert.equal(await outside({ event: "UserPromptSubmit", ask: 1 }), null);
  assert.equal(await outside({ event: "Stop", ask: 2 }), null);
  assert.equal(read, 0);

  // With the option off Claude Code waits on no hook, so nothing is read or said.
  const { hook, seen } = session();
  assert.equal(await hook({ event: "UserPromptSubmit" }), null);
  assert.equal(await hook({ event: "Stop" }), null);
  assert.deepEqual(seen, []);
});

test("goes on without the plan when the changes cannot be read", async () => {
  const hook = autoPlan(
    async () => 1,
    async () => Promise.reject(new Error("git failed")),
    () => [],
  );
  await hook({ event: "UserPromptSubmit", ask: 1 });
  assert.equal(await hook({ event: "Stop", ask: 2 }), null);
});

test("the example in the rule Claude is given is read as it is written", () => {
  const rule = readFileSync(new URL("../src-tauri/src/plan_rule.md", import.meta.url), "utf8");
  const example = rule.match(/```markdown\r?\n([\s\S]*?)```/)![1];
  const read = readPlan(example, "feat/name");

  assert.ok("entries" in read, JSON.stringify(read));
  assert.deepEqual(
    read.sections.map((section) => section.title),
    ["Request", "Plan"],
  );
  assert.deepEqual(
    read.entries.map((entry) => entry.path),
    ["src/types.ts", "src/save.ts"],
  );
});

test("the automatic plan is on until it is turned off", () => {
  const held = new Map<string, string>();
  const store = {
    getItem: (key: string) => held.get(key) ?? null,
    setItem: (key: string, value: string) => void held.set(key, value),
  };

  assert.equal(loadAutoPlan(store), true);
  saveAutoPlan(store, false);
  assert.equal(loadAutoPlan(store), false);
  saveAutoPlan(store, true);
  assert.equal(loadAutoPlan(store), true);
});

test("a message written while Claude works is part of the same request", async () => {
  const { prompt, stop, seen } = session();

  await prompt();
  await prompt();
  assert.match((await stop())!, /There is no/);
  // Also what had changed before the message.
  assert.deepEqual(seen, [1]);
});

test("a message written while Claude fixes the plan does not have it asked again", async () => {
  const { prompt, stop, seen } = session();

  await prompt();
  assert.match((await stop())!, /There is no/);
  // Claude has not stopped yet: it is still the same request.
  await prompt();
  assert.equal(await stop(), null);
  // The one after that is another.
  await prompt();
  assert.match((await stop())!, /There is no/);
  assert.deepEqual(seen, [1, 2]);
});

test("a subagent's error or interruption does not drop the request", async () => {
  for (const event of ["Interrupt", "StopFailure"]) {
    const { hook, prompt, stop, seen } = session();

    await prompt();
    await hook({ event, agent: "a1" });
    assert.match((await stop())!, /There is no/, event);
    assert.deepEqual(seen, [1], event);
  }
});
