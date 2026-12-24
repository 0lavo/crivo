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
