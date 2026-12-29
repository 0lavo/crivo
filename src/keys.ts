import type { View } from "./layout.ts";

export type Action =
  | "next"
  | "previous"
  | "review"
  | "pending"
  | "plan"
  | "help"
  | "find"
  | "search"
  | "open"
  | "switch"
  | "agentView"
  | "bothViews"
  | "changesView"
  | "nextBlock"
  | "previousBlock"
  | "block"
  | "comment";

const actions: Record<string, Action> = {
  j: "next",
  k: "previous",
  r: "review",
  n: "pending",
  p: "plan",
  "?": "help",
  ".": "nextBlock",
  ",": "previousBlock",
  b: "block",
  c: "comment",
};

const views: Record<string, Action> = { "1": "agentView", "2": "bothViews", "3": "changesView" };

/**
 * The comment boxes a key may act on, in turn: a report's is beside the agent, a file's or the plan's
 * beside the changes. `inAgent`: the keyboard is on the agent's side.
 */
export function boxOrder(view: View, inAgent: boolean): ("report" | "changes")[] {
  if (view !== "both") return [view === "agent" ? "report" : "changes"];
  return inAgent ? ["report", "changes"] : ["changes", "report"];
}

/**
 * The one box Escape may close. It drops what was written: only on the side with the keyboard, and
 * none when the key is for a search field or a question on top (`taken`).
 */
export const escapes = (view: View, inAgent: boolean, taken: boolean) => (taken ? undefined : boxOrder(view, inAgent)[0]);

/** What a key press asks for. */
export function shortcut(
  press: { key: string; ctrlKey: boolean; altKey: boolean; metaKey: boolean; shiftKey?: boolean; repeat?: boolean },
  typing: boolean,
): Action | undefined {
  // AltGr comes as Ctrl with Alt: it writes a letter.
  if (press.altKey && !press.ctrlKey && !press.metaKey && press.key.toLowerCase() === "s") return "switch";
  if (press.ctrlKey && !press.altKey && !press.metaKey) {
    if (views[press.key]) return views[press.key];
    const key = press.key.toLowerCase();
    if (key === "f") return press.shiftKey ? "search" : "find";
    if (key === "o") return "open";
  }
  if (typing || press.ctrlKey || press.altKey || press.metaKey) return;
  const action = actions[press.key.toLowerCase()];
  // Held down, a key must not mark what was never seen.
  return press.repeat && (action === "review" || action === "block") ? undefined : action;
}

/**
 * What becomes of a key pressed outside a list open on top. "block": it must not reach what is under
 * the list. Nothing: left as it is, so that Escape closes the list.
 */
export function underList(press: Parameters<typeof shortcut>[0]): "help" | "block" | undefined {
  const action = shortcut(press, false);
  if (action === "help") return action;
  if (action || (press.ctrlKey && press.key.toLowerCase() === "a")) return "block";
}

/** With the focus in the terminal, only the way out of it and the views are not Claude Code's. */
export function forCrivo(press: Parameters<typeof shortcut>[0]): boolean {
  const action = shortcut(press, true);
  return action === "switch" || Object.values(views).includes(action!);
}

/** The file `step` places from `current` in the list; from outside the list, only forwards. */
export function neighbour<T>(files: T[], current: T | undefined, step: 1 | -1): T | undefined {
  const at = current === undefined ? -1 : files.indexOf(current);
  if (at < 0) return step > 0 ? files[0] : undefined;
  return files[at + step] ?? current;
}

/** The first file after `current` still to review, going round to the start; never `current`. */
export function nextPending<T>(files: T[], current: T | undefined, reviewed: (file: T) => boolean): T | undefined {
  const at = current === undefined ? -1 : files.indexOf(current);
  const after = [...files.slice(at + 1), ...files.slice(0, Math.max(at, 0))];
  return after.find((file) => !reviewed(file));
}

/** What is left to do with the open file, for the button under it. */
export function afterReview<T>(files: T[], current: T, reviewed: (file: T) => boolean) {
  const next = nextPending(files, current, reviewed);
  const button = !reviewed(current) ? "Mark reviewed" : next !== undefined ? "Next file" : "All reviewed";
  return { button, next } as const;
}
