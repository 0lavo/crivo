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
  /** When its report was read and left behind. */
  read?: number;
  steps: Step[];
  report: string;
};

export type Session = {
  state: State;
  /** What the state goes back to once the question is answered. */
  before: State;
  /** In the order they started. */
  agents: Agent[];
  /** Tasks given out whose subagent has not started. `agent` once the answer says who took it. */
  given: { call: string; kind: string; task: string; agent?: string }[];
  /** Some hook arrived. They may be blocked by the person's own settings. */
  heard: boolean;
};

export const newSession = (): Session => ({ state: "ready", before: "ready", agents: [], given: [], heard: false });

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

const asks = (hook: Hook) =>
  hook.event === "PermissionRequest" || (hook.event === "PreToolUse" && hook.tool === "AskUserQuestion");

/** Claude Code's own state after `hook`. */
function state(session: Session, hook: Hook): Pick<Session, "state" | "before"> {
  const { state, before } = session;
  if (asks(hook)) return { state: "asking", before: state === "asking" ? before : state };
  if (hook.event === "UserPromptSubmit") return { state: "working", before };
  if (hook.event === "Stop" || hook.event === "Interrupt") return { state: "turn", before };
  const tool = hook.event === "PreToolUse" || hook.event.startsWith("PostToolUse");
  // Answered: back to what was going on. A subagent's tools say nothing else of Claude Code.
  if (state === "asking") return { state: tool ? (hook.agent ? before : "working") : state, before };
  return { state: tool && !hook.agent ? "working" : state, before };
}

/** The subagents and the tasks not yet taken, after `hook`. */
function subagents(session: Session, hook: Hook, now: number): Pick<Session, "agents" | "given"> {
  let { agents, given } = session;
  const delegates = hook.tool === "Agent" || hook.tool === "Task";
  if (hook.event === "PreToolUse" && delegates) {
    given = [...given, { call: hook.call ?? "", kind: hook.subagent ?? "general-purpose", task: hook.description ?? "" }];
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
  return { ...state(session, hook), ...subagents(session, hook, now), heard: true };
}

/** What becomes of `id` when another agent is chosen: a report that was on screen is read. */
export function leave(session: Session, id: string, now: number): Session {
  const agents = session.agents.map((agent) =>
    agent.id === id && agent.ended !== undefined && agent.read === undefined ? { ...agent, read: now } : agent,
  );
  return { ...session, agents };
}

/** Whether ending `claude` would lose work. In doubt, it would. */
export function busy(session: Session, running: boolean): boolean {
  const idle = session.state === "ready" || session.state === "turn";
  return running && (!session.heard || !idle || session.agents.some((agent) => agent.ended === undefined));
}

export function clock(ms: number): string {
  const seconds = Math.floor(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}
