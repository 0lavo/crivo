import assert from "node:assert/strict";
import { test } from "node:test";
import { newSession } from "../src/agents.ts";
import type { Changes } from "../src/autoplan.ts";
import { claudeSession, pasteBlocked, shownAs } from "../src/claude.ts";

const changes: Changes = {
  branch: "feat/x",
  plan: null,
  plan_unreadable: false,
  files: [{ path: "a.ts", untracked: false, folders: [] }],
};

/** A main Claude Code with a change and no plan; `compared` holds the comparison back. */
function claude(compared: Promise<unknown> = Promise.resolve()) {
  const replies: [number, string | null][] = [];
  const calls: string[] = [];
  const session = claudeSession({
    snapshot: async () => "before",
    changes: async () => {
      await compared;
      return changes;
    },
    ignored: () => [],
    reply: async (ask, problem) => void replies.push([ask, problem]),
    now: () => 1000,
    changed: () => {},
    needsYou: () => calls.push(session.now.session.state),
  });
  session.start();
  session.running(true);
  const prompt = () => session.hook({ event: "UserPromptSubmit", ask: 1 });
  const stop = () => session.hook({ event: "Stop", ask: 2 });
  const shown = () => shownAs(session.now, true);
  const subagent = () => session.hook({ event: "SubagentStart", agent: "s1", kind: "Explore" });
  return { session, replies, calls, prompt, stop, shown, subagent };
}

test("its line and ring follow its hooks", async () => {
  const { session, shown, prompt } = claude();
  assert.deepEqual(shownAs(session.now, false), { line: "Not started", ring: "needs" });
  assert.deepEqual(shown(), { line: "Ready", ring: "needs" });
  await prompt();
  assert.deepEqual(shown(), { line: "Working", ring: "working" });
  await session.hook({ event: "PermissionRequest", tool: "Bash", command: "ls" });
  assert.deepEqual(shown(), { line: "Needs you", ring: "needs" });
});

test("asks for the plan once, and goes on working while it writes it", async () => {
  const { replies, prompt, stop, shown } = claude();
  await prompt();
  await stop();
  assert.match(replies[1][1]!, /There is no/);
  assert.equal(shown().line, "Working");

  await stop();
  assert.deepEqual(replies[2], [2, null]);
  assert.equal(shown().line, "Your turn");
});

test("says when it comes to need the person, and not while it writes the plan", async () => {
  const { session, calls, prompt, stop } = claude();
  await prompt();
  await session.hook({ event: "PermissionRequest", tool: "Bash", command: "ls" });
  await session.hook({ event: "PermissionRequest", tool: "Bash", command: "rm a" });
  assert.deepEqual(calls, ["asking"]);
  await session.hook({ event: "PostToolUse", tool: "Bash", command: "ls" });
  await session.hook({ event: "PostToolUse", tool: "Bash", command: "rm a" });

  // Stopped, but asked for the plan: it goes on.
  await stop();
  assert.deepEqual(calls, ["asking"]);
  await stop();
  assert.deepEqual(calls, ["asking", "turn"]);
});

test("exit with Subagents at work ends them", async () => {
  const { session, subagent, prompt, shown } = claude();
  await prompt();
  await subagent();
  assert.equal(session.now.session.agents[0].ended, undefined);

  session.running(false);

  assert.equal(session.now.session.agents[0].ended, 1000);
  assert.deepEqual(shown(), { line: "Not running", ring: "off" });
});

test("a Report counts as read once it was seen and left", async () => {
  const { session, subagent } = claude();
  await subagent();
  await session.hook({ event: "SubagentStop", agent: "s1", report: "done" });

  session.see("s1");
  session.leave("s1");

  assert.equal(session.now.session.agents[0].read, 1000);
});

for (const event of ["Interrupt", "StopFailure"]) {
  test(`${event} while the changes are compared leaves it at the person's turn`, async () => {
    let compare = () => {};
    const { session, prompt, stop, shown } = claude(new Promise<void>((done) => (compare = done)));
    await prompt();
    const stopping = stop();
    await session.hook({ event });
    compare();
    await stopping;

    assert.equal(shown().line, "Your turn");
  });
}

test("a new one starts with nothing of the last", async () => {
  const { session, subagent, prompt } = claude();
  await prompt();
  await subagent();

  session.start();

  assert.deepEqual(session.now.session.agents, []);
  assert.equal(session.now.session.state, "ready");
});

test("restart with a comparison pending: the old answer changes nothing in the new one", async () => {
  const comparison = Promise.withResolvers<void>();
  const { session, replies, prompt, stop, shown } = claude(comparison.promise);
  await prompt();
  const pending = stop();

  session.running(false);
  session.start();
  session.running(true);
  comparison.resolve();
  await pending;

  assert.deepEqual(shown(), { line: "Ready", ring: "needs" });
  assert.equal(replies.length, 2);
});

test("exit with a comparison pending leaves it as it exited", async () => {
  const comparison = Promise.withResolvers<void>();
  const { session, prompt, stop } = claude(comparison.promise);
  await prompt();
  const pending = stop();

  session.running(false);
  comparison.resolve();
  await pending;

  assert.equal(session.now.session.state, "turn");
});

// Not started is not stopped: opening the Comment box starts it.
test("a Comment is open to write before Claude Code is started, not once it stopped or asks", () => {
  const at = (state: "ready" | "asking", running: boolean) => ({ session: { ...newSession(), state }, running });
  assert.equal(pasteBlocked(at("ready", false), false), undefined);
  assert.equal(pasteBlocked(at("ready", true), true), undefined);
  assert.equal(pasteBlocked(at("ready", false), true), "Claude Code is not running.");
  assert.equal(pasteBlocked(at("asking", true), true), "Claude Code needs you first.");
});
