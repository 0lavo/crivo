/** Which sides show: the agent's terminal, the changes, or both with a divider. */
export type View = "agent" | "both" | "changes";

type Kept = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export function loadView(storage: Kept): View {
  const view = storage.getItem("view");
  return view === "agent" || view === "changes" ? view : "both";
}

export const saveView = (storage: Kept, view: View) => storage.setItem("view", view);

/** The agent's share of the width, in percent. */
export const clampDivide = (percent: number) => Math.min(78, Math.max(20, percent));
/** Where the divider is until it is moved. */
export const defaultDivide = (changes: boolean) => (changes ? 33 : 60);

/** Where it was left, or null. */
export function loadDivide(storage: Kept) {
  const percent = Number(storage.getItem("divide"));
  return percent ? clampDivide(percent) : null;
}

export const saveDivide = (storage: Kept, percent: number | null) =>
  percent === null ? storage.removeItem("divide") : storage.setItem("divide", String(percent));

/**
 * The folder whose agent is on: `claude` starts when the agent is first shown, then goes on hidden.
 * Another folder forgets it.
 */
export const startedIn = (started: string, root: string, view: View) =>
  view !== "changes" || started === root ? root : "";
