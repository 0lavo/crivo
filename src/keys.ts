export type Action = "next" | "previous" | "review" | "pending" | "plan" | "help";

const actions: Record<string, Action> = { j: "next", k: "previous", r: "review", n: "pending", p: "plan", "?": "help" };

/** What a key press asks for. */
export function shortcut(press: { key: string }, typing: boolean): Action | undefined {
  return actions[press.key.toLowerCase()];
}
