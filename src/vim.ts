/** Vim motions, for reading: nothing here changes text. Off unless chosen in "Settings". */
import { Text } from "@codemirror/state";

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

type Goal = { count?: number; /** The column going up and down aims for. */ goal?: number };

/** Where `move` takes `at` in `doc`, its lines after `last` left out. */
export function motion(doc: Text, at: number, move: Motion, { count, goal, last = doc.lines }: Goal & { last?: number } = {}) {
  const times = count ?? 1;
  const line = doc.lineAt(at);
  const numbered = (number: number) => doc.line(Math.max(1, Math.min(number, last)));
  if (move === "down" || move === "up") {
    const to = numbered(line.number + (move === "down" ? times : -times));
    return to.from + Math.min(goal ?? at - line.from, to.length);
  }
  if (move === "left") return Math.max(line.from, at - times);
  if (move === "right") return Math.min(line.to, at + times);
  if (move === "lineStart") return line.from;
  if (move === "lineText") return line.from + line.text.length - line.text.trimStart().length;
  if (move === "lineEnd") return line.to;
  if (move === "top") return numbered(times).from;
  if (move === "bottom") return numbered(last).from;
  if (move === "nextWord" || move === "lastWord" || move === "wordEnd") {
    const text = doc.toString();
    let to = at;
    for (let i = 0; i < times; i++) to = word(text, to, move);
    return to;
  }
  // By paragraph: to the next or last blank line.
  const by = move === "nextParagraph" ? 1 : -1;
  let number = line.number;
  for (let i = 0; i < times; i++) {
    do number += by;
    while (number > 1 && number < last && doc.line(number).text.trim());
  }
  return numbered(number).from;
}

/**
 * The lines as the diff view draws them, each block's removed ones above it, so that the motions
 * read those too. `lines` are the file's now, `old` those it had.
 */
export function shownLines(lines: string[], old: string[], changes: { fromA: number; toA: number; fromB: number }[]) {
  // Removed: `line` is its old number, and `block` which change took it out.
  const rows: { line: number; block?: number }[] = [];
  /** The row of each line of the file. */
  const own: number[] = [];
  const upTo = (end: number) => {
    while (own.length < end) own.push(rows.push({ line: own.length + 1 }) - 1);
  };
  changes.forEach(({ fromA, toA, fromB }, block) => {
    upTo(fromB);
    for (let line = fromA; line < toA; line++) rows.push({ line: line + 1, block });
  });
  upTo(lines.length);
  const drawn = rows.map(({ line, block }) => (block === undefined ? lines : old)[line - 1]);
  const text = Text.of(drawn.length ? drawn : [""]);
  /** Where column `column` of line `line` of the file is, or of its last one. */
  const at = (line: number, column: number) => {
    if (!own.length) return 0;
    const found = text.line(own[Math.max(0, Math.min(line, own.length) - 1)] + 1);
    return found.from + Math.min(column, found.length);
  };
  /** Where the removed lines of change `index` start and end. */
  const block = (index: number) => {
    const first = rows.findIndex((row) => row.block === index);
    const final = rows.findLastIndex((row) => row.block === index);
    return { from: text.line(first + 1).from, to: text.line(final + 1).to };
  };
  return {
    text,
    at,
    block,
    place(offset: number) {
      const found = text.lineAt(offset);
      // No rows at all: an empty file that stayed empty.
      const row: (typeof rows)[number] = rows[found.number - 1] ?? { line: 1 };
      return { ...row, column: offset - found.from };
    },
    /** With `held`, a change, the motion stays among its removed lines. */
    go(from: number, move: Motion, { block: held, ...to }: Goal & { block?: number } = {}) {
      // "42G" is line 42 of the file, whatever is drawn above it.
      const next = move === "top" && to.count ? at(to.count, 0) : motion(text, from, move, to);
      if (held === undefined) return next;
      const ends = block(held);
      if (next >= ends.from && next <= ends.to) return next;
      if (move !== "down" && move !== "up") return Math.max(ends.from, Math.min(next, ends.to));
      // Up and down keep their column on the line where they stop.
      const line = text.lineAt(move === "down" ? ends.to : ends.from);
      return line.from + Math.min(to.goal ?? from - text.lineAt(from).from, line.length);
    },
  };
}
