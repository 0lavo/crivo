import assert from "node:assert/strict";
import { test } from "node:test";
import { apply, busy, clock, leave, newSession, see, type Hook, type Session } from "../src/agents.ts";

/** The session after `hooks`, one second apart. */
const after = (hooks: Hook[], from: Session = newSession()) =>
  hooks.reduce((session, hook, i) => apply(session, hook, (i + 1) * 1000), from);

test("Claude Code is ready, working, asking or waiting for its next turn", () => {
  let now = newSession();
  assert.equal(now.state, "ready");
  const then = (hook: Hook) => (now = apply(now, hook, 0)).state;
  assert.equal(then({ event: "UserPromptSubmit" }), "working");
  assert.equal(then({ event: "PermissionRequest", tool: "Bash" }), "asking");
  assert.equal(then({ event: "PostToolUse", tool: "Bash" }), "working");
  assert.equal(then({ event: "PreToolUse", tool: "AskUserQuestion" }), "asking");
  assert.equal(then({ event: "PostToolUse", tool: "AskUserQuestion" }), "working");
  assert.equal(then({ event: "Stop" }), "turn");
  // What runs behind does not make Claude Code itself work again.
  assert.equal(then({ event: "PreToolUse", tool: "Read", agent: "a1" }), "turn");
  assert.equal(then({ event: "UserPromptSubmit" }), "working");
  assert.equal(then({ event: "Interrupt" }), "turn");
  // But a permission asked for a subagent is asked in the terminal, to the person.
  assert.equal(then({ event: "PermissionRequest", tool: "Bash", agent: "a1" }), "asking");
  assert.equal(then({ event: "PostToolUse", tool: "Bash", agent: "a1" }), "turn");
});

const ask = (call: string, subagent: string, description: string): Hook => ({
  event: "PreToolUse",
  tool: "Agent",
  call,
  subagent,
  description,
});
const starts = (agent: string, kind: string): Hook => ({ event: "SubagentStart", agent, kind });

test("a subagent, from the task it was given to the report it hands over", () => {
  const session = after([
    ask("c1", "fast-verifier", "Check the alerts"),
    starts("a1", "fast-verifier"),
    { event: "PostToolUse", tool: "Agent", call: "c1", launched: "a1", description: "Check the alerts" },
    { event: "PreToolUse", agent: "a1", tool: "Bash", call: "t1", description: "Run the tests", command: "npm test\n# more" },
    { event: "PostToolUse", agent: "a1", tool: "Bash", call: "t1" },
    { event: "PreToolUse", agent: "a1", tool: "Read", call: "t2", path: "C:/r/a.ts" },
    { event: "PostToolUseFailure", agent: "a1", tool: "Read", call: "t2" },
    { event: "PreToolUse", agent: "a1", tool: "Grep", call: "t3", pattern: "expires" },
    { event: "PreToolUse", agent: "a1", tool: "SubagentHandback", report: "<b>FAIL</b>\nas it came" },
    { event: "SubagentStop", agent: "a1", kind: "fast-verifier", report: "closing words" },
  ]);
  assert.deepEqual(session.agents, [
    {
      id: "a1",
      name: "fast-verifier",
      task: "Check the alerts",
      started: 2000,
      ended: 10000,
      report: "<b>FAIL</b>\nas it came",
      steps: [
        { call: "t1", at: 4000, title: "Run the tests", detail: "npm test", running: false, failed: false },
        { call: "t2", at: 6000, title: "Read", detail: "C:/r/a.ts", running: false, failed: true },
        { call: "t3", at: 8000, title: "Search", detail: "expires", running: false, failed: false },
      ],
    },
  ]);
});

test("two of the same kind keep their own tasks, and internal agents do not show", () => {
  const session = after([
    ask("c1", "explorer", "Dates"),
    ask("c2", "explorer", "Timers"),
    starts("a2", "explorer"),
    starts("x", ""),
    starts("a1", "explorer"),
    { event: "PreToolUse", agent: "x", tool: "Read", call: "t" },
    { event: "SubagentStop", agent: "x", kind: "", report: "noise" },
    // Which one is which is only known here.
    { event: "PostToolUse", tool: "Agent", call: "c1", launched: "a1", description: "Dates" },
    { event: "PostToolUse", tool: "Agent", call: "c2", launched: "a2", description: "Timers" },
    { event: "SubagentStop", agent: "a2", kind: "explorer", report: "closing words" },
  ]);
  assert.deepEqual(
    session.agents.map(({ id, task, report }) => [id, task, report]),
    [["a2", "Timers", "closing words"], ["a1", "Dates", ""]],
  );
});

const ran = (...hooks: Hook[]) => after([starts("a1", "explorer"), starts("a2", "explorer"), ...hooks]);

test("a report is read once another agent is chosen, never while its subagent works", () => {
  let session = ran({ event: "SubagentStop", agent: "a1", kind: "explorer" });
  session = leave(see(see(leave(session, "a2", 7000), "a2"), "main"), "a2", 7500);
  assert.deepEqual(session.agents.map((agent) => agent.read), [undefined, undefined]);
  // Finished while its page was not on screen: still to be read.
  assert.equal(leave(session, "a1", 7600).agents[0].read, undefined);
  session = leave(see(session, "a1"), "a1", 8000);
  assert.deepEqual(session.agents.map((agent) => agent.read), [8000, undefined]);
  assert.equal(leave(session, "a1", 9000).agents[0].read, 8000);
});

test("a subagent that is gone without a word is not left working", () => {
  // Claude Code stops, and only the second still runs behind.
  const session = ran({ event: "Stop", running: ["a2"] });
  assert.deepEqual(session.agents.map((agent) => agent.ended), [3000, undefined]);
  // Without the list, nothing is assumed.
  assert.deepEqual(ran({ event: "Stop" }).agents.map((agent) => agent.ended), [undefined, undefined]);
});

test("there is work to lose while anything runs, and if in doubt", () => {
  // No hook was heard: they may be blocked by the person's settings.
  assert.equal(busy(newSession(), true), true);
  assert.equal(busy(newSession(), false), false);
  const turn = after([{ event: "UserPromptSubmit" }, { event: "Stop" }]);
  assert.equal(busy(turn, true), false);
  assert.equal(busy(after([{ event: "UserPromptSubmit" }]), true), true);
  assert.equal(busy(after([{ event: "PermissionRequest" }]), true), true);
  assert.equal(busy(ran({ event: "Stop", running: ["a1"] }), true), true);
});

test("the time of an agent is in minutes and seconds", () => {
  assert.deepEqual([clock(0), clock(5999), clock(316_000), clock(3_600_000)], ["0:00", "0:05", "5:16", "60:00"]);
});

test("the task is not lost when the answer arrives before the subagent says it started", () => {
  const launched = (call: string, agent: string, description: string): Hook => ({
    event: "PostToolUse",
    tool: "Agent",
    call,
    launched: agent,
    description,
  });
  const session = after([
    ask("c1", "explorer", "Dates"),
    ask("c2", "explorer", "Timers"),
    launched("c2", "a2", "Timers"),
    launched("c1", "a1", "Dates"),
    starts("a1", "explorer"),
    starts("a2", "explorer"),
  ]);
  assert.deepEqual(session.agents.map((agent) => [agent.id, agent.task]), [["a1", "Dates"], ["a2", "Timers"]]);
});

const permission = (agent?: string): Hook => ({ event: "PermissionRequest", tool: "Write", path: "C:/r/a.ts", agent });

test("a question stays until it is that one that is answered", () => {
  const read = { tool: "Read", path: "C:/r/b.ts" };
  const others: Hook[] = [
    { event: "PreToolUse", agent: "a2", ...read },
    { event: "PostToolUse", agent: "a2", ...read },
    { event: "PreToolUse", ...read },
    { event: "PostToolUse", ...read },
    // The same file and tool, by someone else.
    { event: "PostToolUse", agent: "a2", tool: "Write", path: "C:/r/a.ts" },
  ];
  for (const asker of [undefined, "a1"]) {
    const asked = after([{ event: "UserPromptSubmit" }, permission(asker)]);
    for (const other of others) assert.equal(apply(asked, other, 0).state, "asking", JSON.stringify([asker, other]));
    const answer = { event: "PostToolUse", tool: "Write", path: "C:/r/a.ts", agent: asker };
    assert.equal(apply(asked, answer, 0).state, "working");
    assert.deepEqual(asked.asks.map((ask) => ask.agent), [asker]);
  }
});

test("a question refused or dropped, which gets no answer of its own", () => {
  const state = (...hooks: Hook[]) => after([{ event: "UserPromptSubmit" }, ...hooks]).state;
  // Esc, or "No" to Claude Code.
  assert.equal(state(permission(), { event: "Interrupt" }), "turn");
  assert.equal(state(permission("a1"), { event: "Interrupt" }), "turn");
  // "No" to a subagent: all that comes is its end.
  assert.equal(state(permission("a1"), { event: "SubagentStop", agent: "a2" }), "asking");
  assert.equal(state(permission("a1"), { event: "SubagentStop", agent: "a1" }), "working");
  assert.equal(state(permission("a1"), { event: "Stop", running: [] }), "turn");
  // Claude Code going on by itself says nothing of what a subagent behind it asks.
  assert.equal(state(permission("a1"), { event: "Stop", running: ["a1"] }), "asking");
  assert.equal(state(permission("a1"), { event: "UserPromptSubmit" }), "asking");
  assert.equal(state(permission(), { event: "UserPromptSubmit" }), "working");
  assert.equal(state(permission(), { event: "Stop" }), "turn");
});

test("a command left running behind is work to lose, on their turn too", () => {
  const left = after([{ event: "UserPromptSubmit" }, { event: "Stop", running: [], behind: true }]);
  assert.equal(left.state, "turn");
  assert.equal(busy(left, true), true);
  // It ended: the next stop says so.
  assert.equal(busy(after([{ event: "Stop", running: [] }], left), true), false);
});

test("a subagent that is resumed is the same one, at work again", () => {
  let session = ran(
    { event: "PreToolUse", agent: "a1", tool: "SubagentHandback", report: "one" },
    { event: "SubagentStop", agent: "a1", kind: "explorer" },
  );
  session = leave(see(session, "a1"), "a1", 8000);
  const task = session.agents[0].task;
  session = after([starts("a1", "explorer")], session);
  assert.deepEqual(session.agents.map((agent) => agent.id), ["a1", "a2"]);
  const { ended, read, seen, report } = session.agents[0];
  assert.deepEqual([ended, read, seen, report, session.agents[0].task], [undefined, undefined, undefined, "", task]);
  // The next report is the one shown.
  session = after([{ event: "SubagentStop", agent: "a1", report: "two" }], session);
  assert.equal(session.agents[0].report, "two");
});

test("a turn cut short by an API error is their turn", () => {
  const failed = after([{ event: "UserPromptSubmit" }, { event: "PreToolUse", tool: "Read" }, { event: "StopFailure" }]);
  assert.equal(failed.state, "turn");
  // Claude Code's own question left with the turn.
  assert.equal(after([{ event: "UserPromptSubmit" }, permission(), { event: "StopFailure" }]).state, "turn");
  // A subagent's error says nothing of Claude Code, which goes on.
  assert.equal(after([{ event: "UserPromptSubmit" }, { event: "StopFailure", agent: "a1" }]).state, "working");
  // It lists nothing of what runs behind, so nothing of it is forgotten.
  const behind = after([{ event: "Stop", running: [], behind: true }, { event: "UserPromptSubmit" }, { event: "StopFailure" }]);
  assert.equal(behind.behind, true);
});
