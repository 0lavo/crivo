export type Action = "next" | "previous" | "review" | "pending" | "plan" | "help";

const actions: Record<string, Action> = { j: "next", k: "previous", r: "review", n: "pending", p: "plan", "?": "help" };

/** What a key press asks for. */
export function shortcut(
  press: { key: string; ctrlKey: boolean; altKey: boolean; metaKey: boolean },
  typing: boolean,
): Action | undefined {
  if (typing || press.ctrlKey || press.altKey || press.metaKey) return;
  return actions[press.key.toLowerCase()];
}

/** The file `step` places from `current` in the list; from outside the list, only forwards. */
export function neighbour<T>(files: T[], current: T | undefined, step: 1 | -1): T | undefined {
  const at = current === undefined ? -1 : files.indexOf(current);
  if (at < 0) return step > 0 ? files[0] : undefined;
  return files[at + step] ?? current;
}
