/**
 * What Crivo knows of the main Claude Code: started, exited, what its hooks told, the answer it is
 * waiting for and the Reports seen. `agents` and `autoplan` are its parts.
 */
import { apply, leave, newSession, resumed, see, type Hook, type Session } from "./agents.ts";
import { autoPlan, type Changes } from "./autoplan.ts";

export type Claude = { session: Session; running: boolean };

export type Outside<Snapshot> = {
  snapshot: () => Promise<Snapshot>;
  changes: (before: Snapshot) => Promise<Changes>;
  ignored: () => string[];
  /** The answer a hook waits for: what is wrong with the plan, or nothing. */
  reply: (ask: number, problem: string | null) => Promise<unknown>;
  now: () => number;
  changed: (claude: Claude) => void;
  /** It came to need the person: a question, or their turn. */
  needsYou: () => void;
};

const lines = { ready: "Ready", working: "Working", asking: "Needs you", turn: "Your turn" };

/** Its line and ring. `started` is false until its terminal is first shown. */
export function shownAs({ session, running }: Claude, started: boolean) {
  const line = !started ? "Not started" : !running ? "Not running" : lines[session.state];
  const ring = !running ? "off" : session.state === "working" ? "working" : "needs";
  return { line, ring } as const;
}

/** Why a Comment cannot be pasted now: a paste into a question could answer it. Before Claude Code
    is started there is nothing in the way: the box starts it. */
export function pasteBlocked({ session, running }: Claude, started: boolean) {
  if (!started) return;
  if (!running) return "Claude Code is not running.";
  if (session.state === "asking") return "Claude Code needs you first.";
}

export function claudeSession<Snapshot>(outside: Outside<Snapshot>) {
  let claude: Claude = { session: newSession(), running: false };
  const follower = () => autoPlan(outside.snapshot, outside.changes, outside.ignored);
  let follow = follower();
  /** Counts each start, exit and turn cut short: what is owed to an earlier one changes nothing after it. */
  let life = 0;

  function set(patch: Partial<Claude>) {
    claude = { ...claude, ...patch };
    outside.changed(claude);
  }

  return {
    get now() {
      return claude;
    },
    /** A new `claude` is being started: what was known of the last one is gone. */
    start() {
      life++;
      follow = follower();
      set({ session: newSession() });
    },
    /** It started, or it exited: what it had at work ends with it. */
    running(yes: boolean) {
      if (!yes) life++;
      set({ running: yes, session: yes ? claude.session : apply(claude.session, { event: "Stop", running: [] }, outside.now()) });
    },
    async hook(hook: Hook) {
      // A subagent's own error or interruption leaves Claude Code at work.
      if (!hook.agent && (hook.event === "Interrupt" || hook.event === "StopFailure")) life++;
      const mine = life;
      const before = claude.session.state;
      set({ session: apply(claude.session, hook, outside.now()) });
      const problem = await follow(hook);
      if (hook.ask !== undefined) {
        // Claude Code waits for this answer, also when there is nothing to ask.
        await outside.reply(hook.ask, problem);
        if (problem && mine === life) set({ session: resumed(claude.session) });
      }
      // Only now: a turn that ends in a request for the plan goes on.
      const { state } = claude.session;
      if (mine === life && state !== before && (state === "asking" || state === "turn")) outside.needsYou();
    },
    see: (id: string) => set({ session: see(claude.session, id) }),
    leave: (id: string) => set({ session: leave(claude.session, id, outside.now()) }),
  };
}
