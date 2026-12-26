/** A project that was opened: its folder, the branch it was on and when. */
export type Recent = { root: string; branch: string; at: number };
type Store = Pick<Storage, "getItem" | "setItem">;

const KEY = "recent";

export function loadRecent(store: Store): Recent[] {
  try {
    const held = JSON.parse(store.getItem(KEY) ?? "[]");
    if (Array.isArray(held)) return held.filter((p) => typeof p?.root === "string" && typeof p.branch === "string");
  } catch {
    // Damaged: the list starts again.
  }
  return [];
}

export function remember(store: Store, project: Recent): Recent[] {
  const list = [project, ...loadRecent(store).filter((p) => p.root !== project.root)].slice(0, 8);
  store.setItem(KEY, JSON.stringify(list));
  return list;
}

export function forget(store: Store, root: string): Recent[] {
  const list = loadRecent(store).filter((p) => p.root !== root);
  store.setItem(KEY, JSON.stringify(list));
  return list;
}

/** "just now", "2 hours ago", "yesterday", "Monday" or a date. */
export function ago(at: number, now: number): string {
  const day = (time: number) => new Date(time).setHours(0, 0, 0, 0);
  // Rounded: a day with a change of clock is an hour short or long.
  const days = Math.round((day(now) - day(at)) / 86_400_000);
  const date = new Date(at);
  if (days <= 0) {
    const minutes = Math.floor((now - at) / 60_000);
    if (minutes < 1) return "just now";
    const [count, unit] = minutes < 60 ? [minutes, "minute"] : [Math.floor(minutes / 60), "hour"];
    return `${count} ${unit}${count === 1 ? "" : "s"} ago`;
  }
  if (days === 1) return "yesterday";
  if (days < 7) return date.toLocaleDateString("en-US", { weekday: "long" });
  const year = date.getFullYear() === new Date(now).getFullYear() ? undefined : "numeric";
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric", year });
}
