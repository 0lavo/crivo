/** Vim motions, for reading: nothing here changes text. Off unless chosen in "Settings". */
export type Motion =
  | "left" | "right" | "down" | "up" | "nextWord" | "lastWord" | "wordEnd" | "lineStart" | "lineText" | "lineEnd"
  | "top" | "bottom" | "halfDown" | "halfUp" | "nextParagraph" | "lastParagraph";

export type Command =
  | { move: Motion; count?: number }
  | { select: "chars" | "lines" | "none" }
  | { run: "copy" | "find" | "block" | "nextBlock" | "previousBlock" | "next" | "previous" };

/** What was typed so far: a count, and the first key of "gg", "]c" or "[c". */
export type Keys = { count: string; first: string };
export const none: Keys = { count: "", first: "" };

const moves: Record<string, Motion> = {
  h: "left", j: "down", k: "up", l: "right",
  w: "nextWord", b: "lastWord", e: "wordEnd",
  "0": "lineStart", "^": "lineText", $: "lineEnd",
  G: "bottom", "{": "lastParagraph", "}": "nextParagraph",
};

const others: Record<string, Command> = {
  v: { select: "chars" }, V: { select: "lines" }, Escape: { select: "none" },
  y: { run: "copy" }, "/": { run: "find" }, m: { run: "block" }, J: { run: "next" }, K: { run: "previous" },
};

type Page = { scrollTop: number; scrollHeight: number; clientHeight: number };

/**
 * A motion on a page that is only read: it scrolls. Every motion is Vim's there, one that scrolls
 * nothing too: left alone, "b" would mark a block.
 */
export function scroll(command: Command, page: Page) {
  if (!("move" in command)) return false;
  const half = page.clientHeight / 2;
  const by: Partial<Record<Motion, number>> = { down: 60, up: -60, halfDown: half, halfUp: -half };
  if (command.move === "top") page.scrollTop = 0;
  else if (command.move === "bottom") page.scrollTop = page.scrollHeight;
  else page.scrollTop += (by[command.move] ?? 0) * (command.count ?? 1);
  return true;
}

/** Nothing when the key is not Vim's: it is the review's, and what was half typed is over. */
export function vimKey(keys: Keys, key: string, ctrl: boolean): { keys: Keys; command?: Command } | undefined {
  if (key === "Shift" || key === "Control") return { keys };
  const done = (command: Command) => ({ keys: none, command });
  const count = keys.count ? { count: Number(keys.count) } : {};
  if (ctrl) return key === "d" || key === "u" ? done({ move: key === "d" ? "halfDown" : "halfUp" }) : undefined;
  if (keys.first) {
    if (keys.first === "g" && key === "g") return done({ move: "top", ...count });
    if (keys.first !== "g" && key === "c") return done({ run: keys.first === "]" ? "nextBlock" : "previousBlock" });
    return;
  }
  if (/^\d$/.test(key) && (key !== "0" || keys.count)) return { keys: { ...keys, count: keys.count + key } };
  if (key === "g" || key === "]" || key === "[") return { keys: { ...keys, first: key } };
  // "42G" is line 42, not the last one.
  if (key === "G" && keys.count) return done({ move: "top", ...count });
  if (Object.hasOwn(moves, key)) return done({ move: moves[key], ...count });
  if (Object.hasOwn(others, key)) return done(others[key]);
}

/** Where `motion` goes from `at`, a word being letters and digits together, or signs together. */
export function word(text: string, at: number, motion: "nextWord" | "lastWord" | "wordEnd") {
  const words = [...text.matchAll(/[\p{L}\p{N}_]+|[^\s\p{L}\p{N}_]+/gu)];
  if (motion === "nextWord") return words.find((found) => found.index > at)?.index ?? text.length;
  if (motion === "lastWord") return words.findLast((found) => found.index < at)?.index ?? 0;
  const found = words.find((found) => found.index + found[0].length - 1 > at);
  return found ? found.index + found[0].length - 1 : text.length;
}
