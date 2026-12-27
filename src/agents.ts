/** What of a hook's input arrives from `hooks.rs`. */
export type Hook = {
  event: string;
  agent?: string;
  kind?: string;
  tool?: string;
  call?: string;
  description?: string;
  command?: string;
  path?: string;
  pattern?: string;
  subagent?: string;
  launched?: string;
  report?: string;
  running?: string[];
  /** Claude Code waits for `hook_reply` with this number. */
  ask?: number;
};

/** Claude Code itself: it needs the person when `ready`, `asking` or on their `turn`. */
export type State = "ready" | "working" | "asking" | "turn";

export type Step = { call: string; at: number; title: string; detail: string; running: boolean; failed: boolean };

/** A subagent. It is at work while `ended` is missing. */
export type Agent = {
  id: string;
  name: string;
  task: string;
  started: number;
  ended?: number;
  /** Its report has been on screen. */
  seen?: boolean;
  /** When its report was read and left behind. */
  read?: number;
  steps: Step[];
  report: string;
};

/** A question put to the person in the terminal, and by whom: no `agent` is Claude Code itself. */
export type Ask = { agent?: string; what: string };

export type Session = {
  state: State;
  /** What Claude Code is at, under any question still open. */
  doing: State;
  asks: Ask[];
  /** In the order they started. */
  agents: Agent[];
  /** Tasks given out whose subagent has not started. `agent` once the answer says who took it. */
  given: { call: string; kind: string; task: string; agent?: string }[];
};

export const newSession = (): Session => ({
  state: "ready",
  doing: "ready",
  asks: [],
  agents: [],
  given: [],
});

/** The most steps kept of a subagent. */
const STEPS = 500;

const line = (text = "") => text.split("\n")[0];

const titles: Record<string, string> = {
  Grep: "Search",
  Glob: "Find files",
  WebSearch: "Search the web",
  WebFetch: "Fetch",
};

/** What a subagent is doing, from the tool it calls. */
function step(hook: Hook, at: number): Step {
  const tool = hook.tool ?? "";
  const shell = tool === "Bash" || tool === "PowerShell";
  const title = shell || tool === "Agent" ? (hook.description ?? line(hook.command)) : (titles[tool] ?? tool);
  const detail = line(hook.command ?? hook.path ?? hook.pattern ?? (tool === "Agent" ? "" : hook.description));
  return { call: hook.call ?? "", at, title, detail, running: true, failed: false };
}

const end = (agent: Agent, now: number): Agent => ({
  ...agent,
  ended: now,
  steps: agent.steps.map((step) => ({ ...step, running: false })),
});

/** What `hook` tells of one subagent. */
function change(agent: Agent, hook: Hook, now: number): Agent {
  if (hook.event === "SubagentStop") return end({ ...agent, report: agent.report || (hook.report ?? "") }, now);
  if (hook.event === "PreToolUse") {
    // Not a step: the report itself.
    if (hook.tool === "SubagentHandback") return { ...agent, report: hook.report ?? "" };
    return { ...agent, steps: [...agent.steps, step(hook, now)].slice(-STEPS) };
  }
  if (!hook.event.startsWith("PostToolUse")) return agent;
  const failed = hook.event === "PostToolUseFailure";
  const steps = agent.steps.map((done) => (done.call === hook.call ? { ...done, running: false, failed } : done));
  return { ...agent, steps };
}

const asking = (hook: Hook) =>
  hook.event === "PermissionRequest" || (hook.event === "PreToolUse" && hook.tool === "AskUserQuestion");

/** The questions still open after `hook`. */
function questions(asks: Ask[], hook: Hook): Ask[] {
  // `PermissionRequest` names no call: what is asked for is what tells one from another.
  const what = [hook.agent, hook.tool, hook.command ?? hook.path ?? hook.pattern].join("\n");
  if (asking(hook)) return [...asks.filter((ask) => ask.what !== what), { agent: hook.agent, what }];
  if (hook.event.startsWith("PostToolUse")) return asks.filter((ask) => ask.what !== what);
  // A refusal has no answer of its own. Esc takes the question off the screen; a new prompt or the
  // end of a turn settle Claude Code's own; a subagent's end settles its own.
  if (hook.event === "Interrupt") return [];
  if (hook.event === "SubagentStop") return asks.filter((ask) => ask.agent !== hook.agent);
  const over = hook.event === "Stop" || hook.event === "StopFailure";
  if (hook.event === "UserPromptSubmit" || (over && !hook.agent)) {
    const running = hook.running;
    return asks.filter((ask) => ask.agent && (!running || running.includes(ask.agent)));
  }
  return asks;
}

/** What Claude Code is at after `hook`. A subagent's tools say nothing of it. */
function activity(doing: State, hook: Hook): State {
  if (hook.event === "UserPromptSubmit") return "working";
  // `StopFailure` ends a turn that an API error cut short.
  if (hook.event === "Stop" || (hook.event === "StopFailure" && !hook.agent) || hook.event === "Interrupt") return "turn";
  const tool = hook.event === "PreToolUse" || hook.event.startsWith("PostToolUse");
  return tool && !hook.agent ? "working" : doing;
}

/** The subagents and the tasks not yet taken, after `hook`. */
function subagents(session: Session, hook: Hook, now: number): Pick<Session, "agents" | "given"> {
  let { agents, given } = session;
  const delegates = hook.tool === "Agent" || hook.tool === "Task";
  if (hook.event === "PreToolUse" && delegates) {
    given = [...given, { call: hook.call ?? "", kind: hook.subagent ?? "general-purpose", task: hook.description ?? "" }];
  }
  // Resumed with `SendMessage`: it starts again under the same id, and is the same entry.
  if (hook.event === "SubagentStart" && agents.some((agent) => agent.id === hook.agent)) {
    const again = { ended: undefined, read: undefined, seen: undefined, report: "" };
    return { agents: agents.map((agent) => (agent.id === hook.agent ? { ...agent, ...again } : agent)), given };
  }
  // Claude Code's own helpers come with no type: they are not shown.
  if (hook.event === "SubagentStart" && hook.kind && hook.agent) {
    const next =
      given.find((task) => task.agent === hook.agent) ?? given.find((task) => !task.agent && task.kind === hook.kind);
    given = given.filter((task) => task !== next);
    const agent = { id: hook.agent, name: hook.kind, task: next?.task ?? "", started: now, steps: [], report: "" };
    return { agents: [...agents, agent], given };
  }
  // The answer says which subagent took which task, in case the guess by type was wrong.
  // Hooks run side by side: this answer may come before the subagent says it started.
  if (hook.event === "PostToolUse" && delegates && hook.launched) {
    const started = agents.some((agent) => agent.id === hook.launched);
    given = started
      ? given.filter((task) => task.call !== hook.call)
      : given.map((task) => (task.call === hook.call ? { ...task, agent: hook.launched } : task));
    agents = agents.map((agent) =>
      agent.id === hook.launched ? { ...agent, task: hook.description ?? agent.task } : agent,
    );
  }
  // When Claude Code stops it lists what still runs behind: the others ended without a word.
  const running = hook.event === "Stop" ? hook.running : undefined;
  if (running) {
    agents = agents.map((agent) => (agent.ended || running.includes(agent.id) ? agent : end(agent, now)));
  }
  if (hook.agent) agents = agents.map((agent) => (agent.id === hook.agent ? change(agent, hook, now) : agent));
  return { agents, given };
}

export function apply(session: Session, hook: Hook, now: number): Session {
  const asks = questions(session.asks, hook);
  const doing = activity(session.doing, hook);
  return { state: asks.length ? "asking" : doing, doing, asks, ...subagents(session, hook, now) };
}

/** Asked for something as it was stopping, it goes on: not the person's turn until its next tool. */
export const resumed = (session: Session): Session => ({
  ...session,
  state: session.asks.length ? "asking" : "working",
  doing: "working",
});

const mark = (session: Session, id: string, change: (agent: Agent) => Agent): Session => ({
  ...session,
  agents: session.agents.map((agent) => (agent.id === id && agent.ended !== undefined ? change(agent) : agent)),
});

/** The page of `id` is on screen: once its subagent is done, that shows the report. */
export const see = (session: Session, id: string) => mark(session, id, (agent) => ({ ...agent, seen: true }));

/** What becomes of `id` when another agent is chosen: a report that was on screen is read. */
export const leave = (session: Session, id: string, now: number) =>
  mark(session, id, (agent) => (agent.seen ? { ...agent, read: agent.read ?? now } : agent));

/** The subagents by where the sidebar shows them; those read, in the order they were. */
export const places = (agents: Agent[]) => ({
  working: agents.filter((agent) => agent.ended === undefined),
  unread: agents.filter((agent) => agent.ended !== undefined && agent.read === undefined),
  read: agents.filter((agent) => agent.read !== undefined).sort((a, b) => a.read! - b.read!),
});

export function clock(ms: number): string {
  const seconds = Math.floor(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}
