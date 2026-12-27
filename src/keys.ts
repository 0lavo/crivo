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
  | "nextBlock"
  | "previousBlock"
  | "block";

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
};

/** What a key press asks for. */
export function shortcut(
  press: { key: string; ctrlKey: boolean; altKey: boolean; metaKey: boolean; shiftKey?: boolean; repeat?: boolean },
  typing: boolean,
): Action | undefined {
  if (press.ctrlKey && !press.altKey && !press.metaKey) {
    const key = press.key.toLowerCase();
    if (key === "f") return press.shiftKey ? "search" : "find";
    if (key === "o") return "open";
  }
  if (typing || press.ctrlKey || press.altKey || press.metaKey) return;
  const action = actions[press.key.toLowerCase()];
  // Held down, a key must not mark what was never seen.
  return press.repeat && (action === "review" || action === "block") ? undefined : action;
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
