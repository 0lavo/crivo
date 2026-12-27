/** "Automatic plan": what Crivo asks Claude Code for when a request ends without one. */
import { splitIgnored } from "./ignore.ts";
import { readPlan } from "./plan.ts";

export type Changes = {
  branch: string;
  plan: string | null;
  plan_unreadable: boolean;
  files: { path: string; untracked: boolean; folders: string[] }[];
};

/** The most files named in one request: a generated folder can hold thousands. */
const NAMED = 20;

/** What is wrong with the plan after a request that changed `files`; null when nothing is. */
export function planProblem({ branch, plan: text, plan_unreadable, files }: Changes, ignored: string[]): string | null {
  // Claude may not be able to fix it, and the app already says it could not be read.
  if (plan_unreadable) return null;
  // The plan's own folder, in case its `.gitignore` is missing.
  const changed = splitIgnored(files, ignored).shown.filter((file) => !file.path.startsWith(".crivo/"));
  if (!changed.length) return null;
  const open = ` The open branch is "${branch}".`;
  const plan = readPlan(text, branch);
  if ("problem" in plan) return plan.problem + open;
  const named = new Set(plan.entries.map((entry) => entry.path));
  const missing = changed.filter((file) => !named.has(file.path)).map((file) => file.path);
  if (!missing.length) return null;
  const more = missing.length > NAMED ? ` and ${missing.length - NAMED} more` : "";
  const list = missing.slice(0, NAMED).join(", ") + more;
  return `The Diff map in .crivo/revisao.md does not name these changed files: ${list}.` + open;
}

/** What of a hook tells a request's start and end. `ask`: Claude Code waits for the answer. */
export type Turn = { event: string; agent?: string; ask?: number; running?: string[] };

/**
 * Follows one session of Claude Code and says, for each hook it waits on, what to ask it for: only
 * ever at a `Stop`, and once per request. `snapshot` and `changes` fail outside a Git repository.
 */
export function autoPlan<Snapshot>(
  snapshot: () => Promise<Snapshot>,
  changes: (before: Snapshot) => Promise<Changes>,
  ignored: () => string[],
) {
  /** The request being followed, and its files as it began. `ended` once it stopped for good. */
  let request: { before: Promise<Snapshot | null>; asked: boolean; ended?: boolean } | undefined;

  return async ({ event, agent, ask, running }: Turn): Promise<string | null> => {
    // A subagent's own error or interruption leaves Claude Code at work.
    if (!agent && (event === "Interrupt" || event === "StopFailure")) request = undefined;
    // Claude Code waits on no other hook, and on none with the option off.
    if (ask === undefined) return null;
    // Until Claude stops, a message or its subagents' news is still the same request: what it had
    // changed by then must not be taken for old.
    if (event === "UserPromptSubmit" && (!request || request.ended)) {
      request = { before: snapshot().catch(() => null), asked: false };
      await request.before;
    }
    if (event !== "Stop" || !request) return null;
    const mine = request;
    mine.ended = !running?.length;
    if (!mine.ended) return null;
    const before = await mine.before;
    if (before === null || mine.asked) return null;
    try {
      const problem = planProblem(await changes(before), ignored());
      mine.asked = problem !== null;
      // Asked, Claude has not stopped yet: it goes on, and it is the same request.
      mine.ended = !mine.asked;
      return problem;
    } catch {
      // Claude is never held over something Crivo could not read.
      return null;
    }
  };
}

type Store = Pick<Storage, "getItem" | "setItem">;

/** The "Automatic plan" setting, read as each session of Claude Code starts. */
export const loadAutoPlan = (store: Store) => store.getItem("autoPlan") !== "off";

export const saveAutoPlan = (store: Store, on: boolean) => store.setItem("autoPlan", on ? "on" : "off");
