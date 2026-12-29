// The diff view: @codemirror/merge showing Git's blocks (ADR 0005).
// Ported from prototipo/medicao/cm.js, on the branch prototype/vista-de-diffs.
import { selectAll, standardKeymap } from "@codemirror/commands";
import { HighlightStyle, LanguageDescription, syntaxHighlighting } from "@codemirror/language";
import { languages } from "@codemirror/language-data";
import { Change, Chunk, getChunks, uncollapseUnchanged, unifiedMergeView } from "@codemirror/merge";
import { Compartment, EditorSelection, EditorState, SelectionRange, StateEffect, Text, type Extension } from "@codemirror/state";
import { Decoration, EditorView, gutter, GutterMarker, highlightActiveLineGutter, keymap, lineNumbers } from "@codemirror/view";
import { tags } from "@lezer/highlight";
import { onScreen } from "./blocks";
import { removedLines, selectedLines, type Picked } from "./comment";
import type { readDiff } from "./diff";
import { editorDocs } from "./editor-docs";
import { positions, type Match } from "./find";
import { motion, shownLines, type Command, type Motion } from "./vim";

type Diff = ReturnType<typeof readDiff>;

const colours = HighlightStyle.define([
  { tag: [tags.keyword, tags.tagName, tags.atom, tags.bool], color: "var(--keyword)" },
  { tag: [tags.string, tags.number, tags.regexp], color: "var(--literal)" },
  { tag: tags.comment, color: "var(--comment)" },
  { tag: [tags.typeName, tags.className, tags.namespace, tags.attributeName], color: "var(--type)" },
  { tag: [tags.function(tags.variableName), tags.function(tags.propertyName)], color: "var(--function)" },
]);

const look = EditorView.theme({
  "&": { height: "100%" },
  // The caret alone does not do: at the start of a file it can be folded away.
  // Over the numbers and the scrollbar, which would paint over an outline.
  "&.cm-focused": { outline: "none" },
  "&.cm-focused::after": {
    content: '""',
    position: "absolute",
    inset: "0",
    border: "2px solid var(--dimmed)",
    pointerEvents: "none",
    zIndex: "300",
  },
  ".cm-scroller": { fontFamily: '"IBM Plex Mono", monospace', fontSize: "var(--code-size, 14px)", lineHeight: "calc(var(--code-size, 14px) + 10px)" },
  // The room there is, no more: with lines wrapped the editor can keep the width of a wider window
  // as flex-basis, and the file would scroll sideways.
  // The tab width goes over the editor's own, which it writes on the element.
  ".cm-content": {
    caretColor: "var(--text)",
    flexBasis: "0 !important",
    minWidth: "0",
    tabSize: "var(--tab-width, 4) !important",
  },
  ".cm-gutters": { backgroundColor: "var(--sheet)", color: "var(--dimmed)", border: "none" },
  ".cm-gutterElement": { whiteSpace: "pre", textAlign: "right", paddingLeft: "8px" },
  // Fixed widths, so that the code always starts at the same place, whatever a column holds.
  ".cm-old-numbers, .cm-lineNumbers": { width: "calc(var(--digits) * 1ch + 8px)" },
  ".cm-signs": { width: "2ch" },
  ".cm-review": { width: "24px" },
  ".cm-review input": { margin: "5px 0 0", accentColor: "var(--accent)" },
  // Where B acts.
  ".cm-review input.current": { outline: "2px solid var(--text)", outlineOffset: "2px" },
  // The coloured background starts at the sign; the line numbers have none.
  ".cm-signs .cm-gutterElement": { width: "2ch", paddingLeft: "4px", borderLeft: "3px solid transparent" },
  ".cm-signs .cm-gutterElement.added": {
    backgroundColor: "var(--added)",
    borderLeftColor: "var(--added-bar)",
    color: "var(--added-sign)",
  },
  ".cm-signs .cm-gutterElement.removed": {
    backgroundColor: "var(--removed)",
    borderLeftColor: "var(--removed-bar)",
    color: "var(--removed-sign)",
  },
  "&.cm-merge-b .cm-changedLine": { backgroundColor: "var(--added)" },
  "&.cm-merge-b .cm-deletedChunk": { backgroundColor: "var(--removed)" },
  "&.cm-merge-b .cm-deletedChunk del": { textDecoration: "none" },
  // The library draws every removed line, however many. Off screen they are not laid out, which
  // cuts the longest task after "show" on a 30,000-line lockfile from about 600 to 340 ms. The page
  // still does not respond for 650 to 710 ms: an exception in ADR 0005.
  // Only the height is kept: a width remembered from a wider window would scroll sideways.
  ".cm-deletedChunk .cm-deletedLine": { contentVisibility: "auto", containIntrinsicHeight: "auto 24px" },
  // One number or sign for each removed line, placed where its line ends up once wrapped.
  ".cm-rows": { position: "relative" },
  ".cm-rows span": { position: "absolute" },
  ".cm-old-numbers .cm-rows span": { right: "0" },
  ".cm-signs .cm-rows span": { left: "0" },
  // A band the colour of the app behind, saying how much is folded away.
  ".cm-collapsedLines": { background: "var(--background)", color: "var(--dimmed)", fontSize: "13px" },
  ".cm-collapsedLines::before, .cm-collapsedLines::after": { content: '""' },
  ".cm-content > .cm-line.cm-phantom": { height: "0", lineHeight: "0", overflow: "hidden", padding: "0" },
  // With everything selected, we light the file's lines. The browser would also light the removed
  // ones, which are not copied, and stops short of the last line before a folded bar.
  "&.cm-all ::selection": { backgroundColor: "transparent" },
  "&.cm-all .cm-content > .cm-line:not(.cm-phantom)": { backgroundColor: "var(--selected)" },
});

/** Ctrl+A, or a "Select all": the whole of the file's text. */
const wholeFile = (state: EditorState) => {
  const { from, to } = state.selection.main;
  return from === 0 && to === state.doc.length;
};

const selecting = [
  EditorView.editorAttributes.compute(["selection", "doc"], (state) => ({
    class: state.doc.length && wholeFile(state) ? "cm-all" : "",
  })),
  // The browser's own "Select all", from the right-click menu, selects nothing next to a folded
  // bar. It alone announces itself on the content itself: the mouse is handled by CodeMirror.
  EditorView.domEventHandlers({
    selectstart(event, view) {
      if (event.target !== view.contentDOM) return false;
      event.preventDefault();
      selectAll(view);
      return true;
    },
  }),
];

class Mark extends GutterMarker {
  constructor(
    readonly text: string,
    kind = "",
  ) {
    super();
    this.elementClass = kind;
  }
  eq(other: Mark) {
    return other.text === this.text && other.elementClass === this.elementClass;
  }
  toDOM() {
    return document.createTextNode(this.text);
  }
}

const linesBetween = (doc: Text, from: number, to: number) =>
  from === to ? 0 : doc.lineAt(Math.min(to, doc.length + 1) - 1).number - doc.lineAt(from).number + 1;

/** The margin beside removed lines: empty, and filled once they are on screen. */
class Rows extends GutterMarker {
  constructor(
    readonly position: number,
    readonly sign: boolean,
  ) {
    super();
    this.elementClass = sign ? "removed" : "";
  }
  eq(other: Rows) {
    return other.position === this.position && other.sign === this.sign;
  }
  toDOM() {
    const rows = document.createElement("div");
    rows.className = "cm-rows";
    rows.dataset.at = String(this.position);
    if (this.sign) rows.dataset.sign = "";
    return rows;
  }
}

/** Calls `then` for those of `lines`, in order down the page, between `top` and `bottom`. */
function eachBetween(
  lines: NodeListOf<Element>,
  top: number,
  bottom: number,
  then: (element: Element, index: number) => void,
) {
  let low = 0;
  let high = lines.length;
  // The first one that does not end above, found by halves.
  while (low < high) {
    const middle = (low + high) >> 1;
    if (lines[middle].getBoundingClientRect().bottom < top) low = middle + 1;
    else high = middle;
  }
  for (let i = low; i < lines.length && lines[i].getBoundingClientRect().top <= bottom; i++) then(lines[i], i);
}

/** The removed lines that the widget at `position` shows. */
const removedAt = (view: EditorView, position: number) =>
  getChunks(view.state)?.chunks.find((c) => c.fromB === position && c.toA > c.fromA);

/** The old line number of each line; next to removed lines, their numbers are stacked. */
function oldNumbers(original: Text, phantom: boolean) {
  return gutter({
    class: "cm-old-numbers",
    lineMarker(view, line) {
      const info = getChunks(view.state);
      if (!info || (phantom && line.from === view.state.doc.length)) return null;
      let offset = 0;
      for (const c of info.chunks) {
        if (line.from < c.fromB) break;
        if (line.from < c.toB) return null;
        offset += linesBetween(original, c.fromA, c.toA) - linesBetween(view.state.doc, c.fromB, c.toB);
      }
      return new Mark(String(view.state.doc.lineAt(line.from).number + offset));
    },
    widgetMarker: (view, _widget, block) => (removedAt(view, block.from) ? new Rows(block.from, false) : null),
  });
}

/** `+` or `−`, with the bar: the difference does not rest on colour alone. */
function signs() {
  return gutter({
    class: "cm-signs",
    lineMarker(view, line) {
      const changed =
        view.state.doc.length &&
        getChunks(view.state)?.chunks.some((c) => line.from >= c.fromB && line.from < c.toB);
      return changed ? new Mark("+", "added") : null;
    },
    widgetMarker: (view, _widget, block) => (removedAt(view, block.from) ? new Rows(block.from, true) : null),
  });
}

/** The reviewed blocks, or the one the keyboard is on, changed: the boxes are drawn again. */
const redraw = StateEffect.define<null>();

class Box extends GutterMarker {
  constructor(
    readonly label: string,
    readonly checked: boolean,
    readonly current: boolean,
    readonly onchange: (checked: boolean) => void,
  ) {
    super();
  }
  eq(other: Box) {
    return other.label === this.label && other.checked === this.checked && other.current === this.current;
  }
  toDOM() {
    const box = document.createElement("input");
    box.type = "checkbox";
    box.checked = this.checked;
    // The keyboard has B: these are for the mouse, and take no turn in the Tab order.
    box.tabIndex = -1;
    box.className = this.current ? "current" : "";
    box.setAttribute("aria-label", this.label);
    // The focus stays in the code.
    box.onmousedown = (event) => event.preventDefault();
    box.onchange = () => this.onchange(box.checked);
    return box;
  }
}

/** Git's blocks, handed to the library ready-made: left to work them out, it gives another diff. */
function chunks(diff: Diff, a: Text, b: Text) {
  const start = (doc: Text, line: number) => doc.line(line + 1).from;
  return diff.changes.map((c) => {
    const fromA = start(a, c.fromA);
    const toA = start(a, c.toA);
    const fromB = start(b, c.fromB);
    const toB = start(b, c.toB);
    return new Chunk([new Change(0, toA - fromA, 0, toB - fromB)], fromA, toA, fromB, toB);
  });
}

/** The stretch of characters `from`–`to` of a drawn line, however many nodes it is cut into. */
function stretch(line: Element, from: number, to: number) {
  const walker = document.createTreeWalker(line, NodeFilter.SHOW_TEXT);
  const range = new Range();
  let seen = 0;
  for (let node; (node = walker.nextNode()); ) {
    const end = seen + node.textContent!.length;
    if (from >= seen && from <= end) range.setStart(node, from - seen);
    if (to <= end) {
      range.setEnd(node, to - seen);
      return range;
    }
    seen = end;
  }
}

/** Where the reading is: a line of the new file and how far under the top it sits, or, with no
    line to hold on to, how far the view is scrolled. */
export type Position = { line: number; offset: number } | { scroll: number };

export function showDiff(
  parent: HTMLElement,
  path: string,
  diff: Diff,
  start: {
    whole?: boolean;
    at?: Position;
    /** For a file marked block by block: which are reviewed, and what a box asks for. */
    blocks?: { reviewed: boolean[]; onmark: (index: number, reviewed: boolean) => void };
    onselect?: (picked: Picked | undefined) => void;
  } = {},
) {
  const docs = editorDocs(diff);
  const original = Text.of(docs.old);
  const current = Text.of(docs.current);
  // The last line is not one of the file's: hidden, and without a number.
  const phantom = docs.tail || current.length === 0;
  const language = new Compartment();
  const merged = new Compartment();
  let whole = start.whole ?? false;
  // Both number columns have room for the longest number of either version, four digits at least.
  const longest = Math.max(original.lines, current.lines) - (docs.tail ? 1 : 0);
  parent.style.setProperty("--digits", String(Math.max(4, String(longest).length)));

  const merge = () => {
    const extensions = unifiedMergeView({
      original,
      mergeControls: false,
      highlightChanges: false,
      gutter: false,
      ...(whole ? {} : { collapseUnchanged: { margin: 3, minSize: 4 } }),
    }) as any;
    // shortcut: above 2000 removed lines 6.13.0 shows wrong text and ignores the option that turns
    // that off, so the value already built is changed. Remove when the library fixes it.
    for (const e of extensions) if (e.value?.deletedChunkMaxLines) e.value.deletedChunkMaxLines = Infinity;
    // The last extension is the field with the blocks (not exported): start it with Git's.
    extensions.push(extensions.pop()[0].init(() => chunks(diff, original, current)));
    return extensions as Extension;
  };

  // Where each block starts in the new file: its removed lines, if any, are drawn right above.
  const starts = diff.changes.map((c) => current.line(c.fromB + 1).from);
  let reviewed = start.blocks?.reviewed ?? [];
  /** The block the keyboard is on. */
  let block = 0;

  /** The box of the block that starts at `position`: on its removed lines, or else on its first one. */
  function box(position: number, removed: boolean) {
    const index = starts.indexOf(position);
    if (index < 0 || diff.changes[index].toA > diff.changes[index].fromA !== removed) return null;
    const label = `Block ${index + 1} of ${starts.length} reviewed`;
    return new Box(label, Boolean(reviewed[index]), index === block, (checked) => {
      setBlock(index);
      start.blocks!.onmark(index, checked);
    });
  }
  const boxes = gutter({
    class: "cm-review",
    lineMarker: (_view, line) => box(line.from, false),
    widgetMarker: (_view, _widget, line) => box(line.from, true),
    lineMarkerChange: (update) => update.transactions.some((t) => t.effects.some((e) => e.is(redraw))),
  });

  function setBlock(index: number) {
    block = index;
    view.dispatch({ effects: redraw.of(null) });
  }

  /** Whether any of the block is on screen. */
  function visible(index: number) {
    const { fromB, toB } = diff.changes[index];
    const added = toB > fromB;
    const last = added ? view.state.doc.line(toB).from : starts[index];
    const { scrollTop, clientHeight } = view.scrollDOM;
    // The editor's positions start under its top padding.
    const from = scrollTop - view.documentPadding.top;
    return onScreen(view.lineBlockAt(starts[index]), view.lineBlockAt(last), added, from, from + clientHeight);
  }

  /** Puts the keyboard on a block, a little under the top of the view. */
  function goBlock(index: number) {
    setBlock(Math.max(0, Math.min(index, starts.length - 1)));
    at = undefined;
    const from = starts[block];
    view.dispatch({ effects: EditorView.scrollIntoView(from, { y: "start", yMargin: 72 }) });
    drawn(() => {
      const element = chunkAt(from) ?? lineAt(from);
      if (!element) return;
      const top = view.scrollDOM.getBoundingClientRect().top;
      view.scrollDOM.scrollTop += element.getBoundingClientRect().top - top - 72;
    });
  }

  function step(by: 1 | -1) {
    if (!starts.length) return;
    if (visible(block)) return goBlock(block + by);
    // Scrolled away from it: the nearest one that way from here.
    const below = starts.findIndex((from) => view.lineBlockAt(from).top >= view.scrollDOM.scrollTop);
    goBlock(by > 0 ? (below < 0 ? starts.length - 1 : below) : below < 0 ? starts.length - 1 : below - 1);
  }

  /** Marks the block the keyboard is on and goes to the next. One off screen is first shown. */
  function markBlock() {
    if (!start.blocks || !starts.length) return;
    if (!visible(block)) return step(1);
    start.blocks.onmark(block, true);
    goBlock(block + 1);
  }

  function setReviewed(done: boolean[]) {
    reviewed = done;
    view.dispatch({ effects: redraw.of(null) });
  }

  // The text being searched for, and the place reached.
  let sought = "";
  let reached: Match | undefined;
  let painting = 0;
  /** A place to keep to while the editor is still being put together. */
  let at = start.at;

  /** The removed chunk drawn at `position`, if it is near the screen. */
  const chunkAt = (position: number) =>
    [...view.contentDOM.querySelectorAll(".cm-deletedChunk")].find((chunk) => view.posAtDOM(chunk) === position);

  // Only what is on screen is lit: a removed block can have 30 000 lines, all drawn. So this is done
  // again on every scroll.
  function paint() {
    const area = view.scrollDOM.getBoundingClientRect();
    const onScreenOnly = (lines: NodeListOf<Element>, then: (element: Element, index: number) => void) =>
      eachBetween(lines, area.top, area.bottom, then);
    const found = new Highlight();
    const current = new Highlight();
    const light = (element: Element, removed: boolean, line: number) => {
      for (const [from, to] of positions(element.textContent!, sought)) {
        const range = stretch(element, from, to);
        const here = reached?.removed === removed && reached.line === line && reached.from === from;
        if (range) (here ? current : found).add(range);
      }
    };
    if (sought) {
      onScreenOnly(view.contentDOM.querySelectorAll(":scope > .cm-line:not(.cm-phantom)"), (element) =>
        light(element, false, view.state.doc.lineAt(view.posAtDOM(element)).number),
      );
      for (const chunk of view.contentDOM.querySelectorAll(".cm-deletedChunk")) {
        const removed = removedAt(view, view.posAtDOM(chunk));
        if (!removed) continue;
        const first = original.lineAt(removed.fromA).number;
        onScreenOnly(chunk.querySelectorAll(".cm-deletedLine"), (element, i) => light(element, true, first + i));
      }
    }
    CSS.highlights.set("found", found);
    CSS.highlights.set("found-current", current);
    paintRemoved();
  }
  const repaint = () => {
    cancelAnimationFrame(painting);
    painting = requestAnimationFrame(paint);
  };

  let aligning = 0;
  /** Puts the old number and the "−" of each removed line beside it: only those near the screen,
      as there can be 30 000. */
  function align() {
    const area = view.scrollDOM.getBoundingClientRect();
    for (const chunk of view.contentDOM.querySelectorAll(".cm-deletedChunk")) {
      resized.observe(chunk);
      const position = view.posAtDOM(chunk);
      const removed = removedAt(view, position);
      if (!removed) continue;
      const first = original.lineAt(removed.fromA).number;
      const top = chunk.getBoundingClientRect().top;
      const rows: { line: number; y: number }[] = [];
      // A screen more each way, so that scrolling does not show them blank.
      eachBetween(chunk.querySelectorAll(".cm-deletedLine"), area.top - area.height, area.bottom + area.height, (line, i) =>
        rows.push({ line: first + i, y: line.getBoundingClientRect().top - top }),
      );
      for (const column of view.dom.querySelectorAll<HTMLElement>(`.cm-rows[data-at="${position}"]`)) {
        column.replaceChildren(
          ...rows.map(({ line, y }) => {
            const row = document.createElement("span");
            row.textContent = column.dataset.sign === undefined ? String(line) : "−";
            row.style.top = `${y}px`;
            return row;
          }),
        );
      }
    }
  }
  const follow = () => {
    cancelAnimationFrame(aligning);
    aligning = requestAnimationFrame(align);
  };

  /** Once the editor has drawn what was just asked of it. */
  const drawn = (then: () => void) =>
    requestAnimationFrame(() => requestAnimationFrame(() => view.dom.isConnected && then()));

  /** A line wrapped over many rows: scrolls until the characters `from`–`to` are on screen. */
  function bring(line: Element | null | undefined, from: number, to: number) {
    const box = line && stretch(line, from, to)?.getBoundingClientRect();
    if (!box) return;
    const area = view.scrollDOM.getBoundingClientRect();
    if (box.top < area.top || box.bottom > area.bottom) view.scrollDOM.scrollTop += box.top - area.top - area.height / 2;
  }

  /** The drawn line that starts at `position`. */
  const lineAt = (position: number) => {
    const node = view.domAtPos(position).node;
    return (node instanceof Element ? node : node.parentElement)?.closest(".cm-line");
  };

  /** Lights every place with `text` and brings `match` to the screen. */
  function search(text: string, match?: Match) {
    sought = text;
    reached = match;
    at = undefined;
    repaint();
    if (!match) return;
    if (!match.removed) {
      const line = view.state.doc.line(match.line);
      view.dispatch({
        effects: [
          // Folded away: the bar over it opens.
          uncollapseUnchanged.of(view.lineBlockAt(line.from).from),
          EditorView.scrollIntoView(EditorSelection.range(line.from + match.from, line.from + match.to), {
            y: "center",
          }),
        ],
      });
      return;
    }
    const change = diff.changes.find((c) => match.line > c.fromA && match.line <= c.toA)!;
    const position = current.line(change.fromB + 1).from;
    view.dispatch({ effects: EditorView.scrollIntoView(position, { y: "center" }) });
    drawn(() => {
      const line = chunkAt(position)?.querySelectorAll(".cm-deletedLine")[match.line - 1 - change.fromA];
      if (!line) return;
      line.scrollIntoView({ block: "center" });
      bring(line, match.from, match.to);
    });
  }

  /** Opens on a line of the new file, with the caret there and `text` lit. */
  function reveal(number: number, text: string) {
    const line = view.state.doc.line(Math.max(1, Math.min(number, view.state.doc.lines)));
    leaveRemoved();
    const first = positions(line.text, text)[0];
    sought = text;
    reached = first && { removed: false, line: line.number, from: first[0], to: first[1] };
    at = { line: line.number, offset: 72 };
    view.dispatch({ selection: { anchor: line.from + (first?.[0] ?? 0) } });
    view.focus();
    goTo(at);
    repaint();
    if (first) drawn(() => bring(lineAt(line.from), first[0], first[1]));
  }

  // Vim's "v" and "V": the end that stays and the one that moves.
  let visual: { lines: boolean; anchor: number; head: number } | undefined;

  // The removed lines are drawn, not text of the editor's. Vim walks them as `shown()` numbers
  // them, and on one of them its cursor is drawn here; `anchor` is the other end of a selection.
  let red: { at: number; anchor?: number; lines?: boolean } | undefined;
  /** The column that going up and down through removed lines aims for. */
  let goal: number | undefined;
  /** Its line is being brought to the screen. */
  let arriving = false;
  /** The file's own lines: the hidden last one is not among them. */
  const count = phantom ? current.lines - 1 : current.lines;
  let lines: ReturnType<typeof shownLines> | undefined;
  const shown = () => (lines ??= shownLines(current.toJSON().slice(0, count), original.toJSON(), diff.changes));

  /** The drawn lines of change `block`, if it is near the screen. */
  const drawnLines = (block: number) => chunkAt(starts[block])?.querySelectorAll(".cm-deletedLine");

  /** The drawn line of the removed one at `offset`, among those of its block. */
  function removedLine(offset: number, among?: ReturnType<typeof drawnLines>) {
    const { line, block } = shown().place(offset);
    if (block === undefined) return;
    return (among ?? drawnLines(block))?.[line - 1 - diff.changes[block].fromA];
  }

  /** What is selected among removed lines: whole lines for "V". */
  function picked({ at, anchor = at, lines: whole }: NonNullable<typeof red>) {
    const [from, to] = [Math.min(at, anchor), Math.max(at, anchor)];
    const { text } = shown();
    return whole ? { from: text.lineAt(from).from, to: text.lineAt(to).to } : { from, to };
  }

  function paintRemoved() {
    const caret = new Highlight();
    const selected = new Highlight();
    // Or the selection would paint over it.
    caret.priority = 1;
    view.contentDOM.querySelector(".cm-vim-empty")?.classList.remove("cm-vim-empty");
    if (red) {
      const { text, place } = shown();
      const element = removedLine(red.at);
      const length = element?.textContent!.length;
      // At the end of a line it stays on the last character, as Vim's does.
      const column = Math.min(place(red.at).column, (length ?? 0) - 1);
      const range = length ? stretch(element!, column, column + 1) : undefined;
      if (range) caret.add(range);
      else element?.classList.add("cm-vim-empty");
      if (red.anchor !== undefined) {
        const { from, to } = picked(red);
        // A selection stays in its block: its lines are looked up once, not once for each.
        const among = drawnLines(place(red.at).block!);
        for (let number = text.lineAt(from).number; number <= text.lineAt(to).number; number++) {
          const line = text.line(number);
          const drawn = removedLine(line.from, among);
          const part = drawn && stretch(drawn, Math.max(from, line.from) - line.from, Math.min(to, line.to) - line.from);
          if (part) selected.add(part);
        }
      }
    }
    parent.toggleAttribute("data-red", Boolean(red));
    CSS.highlights.set("vim-caret", caret);
    CSS.highlights.set("vim-picked", selected);
  }

  /** The cursor is no longer on a removed line: what was drawn there goes. */
  function leaveRemoved() {
    if (!red) return;
    red = undefined;
    repaint();
  }

  /** Brings the removed line of the cursor to the screen and draws it. */
  function showRemoved() {
    // Or C would still comment what was selected in the file.
    const { main } = view.state.selection;
    if (!main.empty) view.dispatch({ selection: { anchor: main.head } });
    const show = () => {
      if (red) removedLine(red.at)?.scrollIntoView({ block: "nearest" });
      arriving = false;
      paint();
    };
    if (removedLine(red!.at)) return show();
    arriving = true;
    view.dispatch({ effects: EditorView.scrollIntoView(starts[shown().place(red!.at).block!], { yMargin: 72 }) });
    drawn(show);
  }

  /** Where CodeMirror counts the column it keeps from, in pixels: the padding of a line. */
  const indent = () => parseFloat(getComputedStyle(view.contentDOM.querySelector(".cm-line")!).paddingLeft);

  /** One row up or down, from the editor's cursor or from a place on a removed line. */
  function vertical(spot: SelectionRange | number, down: boolean): SelectionRange | number {
    const all = shown();
    const way = down ? "down" : "up";
    if (typeof spot !== "number") {
      const line = view.state.doc.lineAt(spot.head);
      // A wrapped line takes the cursor through its own rows first.
      if (line.number <= count && view.moveToLineBoundary(spot, down).head === (down ? line.to : line.from)) {
        // The column it was keeping, which this line may be too short for.
        const column =
          spot.goalColumn === undefined
            ? spot.head - line.from
            : Math.max(0, Math.round((spot.goalColumn - indent()) / view.defaultCharacterWidth));
        const next = motion(all.text, all.at(line.number, 0), way, { goal: column });
        if (all.place(next).block !== undefined) {
          goal = column;
          return next;
        }
      }
      return view.moveVertically(spot, down);
    }
    const next = motion(all.text, spot, way, { goal });
    const { line, column, block } = all.place(next);
    if (block !== undefined) return next;
    const kept = indent() + goal! * view.defaultCharacterWidth;
    return EditorSelection.cursor(view.state.doc.line(line).from + column, undefined, undefined, kept);
  }

  /** Half a screen, in rows. */
  const half = () => Math.max(1, Math.floor(view.scrollDOM.clientHeight / view.defaultLineHeight / 2));

  /** A motion without a selection, or with one among removed lines: these are read too. */
  function walk(move: Motion, times: number | undefined, head: number) {
    const { doc, selection } = view.state;
    const all = shown();
    const line = doc.lineAt(head);
    const here = red?.at ?? all.at(line.number, head - line.from);
    // A deleted file has no lines of its own: the cursor starts on a removed one.
    let spot: SelectionRange | number =
      red || all.place(here).block !== undefined
        ? here
        : EditorSelection.cursor(head, undefined, undefined, selection.main.goalColumn);
    const way = move === "down" || move === "halfDown" ? 1 : move === "up" || move === "halfUp" ? -1 : 0;
    const rows = move === "down" || move === "up" ? (times ?? 1) : half();
    if (way && typeof spot === "number") goal ??= all.place(spot).column;
    if (!way) goal = undefined;
    // A selection begun on a removed line stays in its block.
    if (red?.anchor !== undefined) {
      const { block } = all.place(red.at);
      red.at = way
        ? all.go(red.at, way > 0 ? "down" : "up", { count: rows, goal, block })
        : all.go(red.at, move, { count: times, block });
      return showRemoved();
    }
    if (way) for (let i = 0; i < rows; i++) spot = vertical(spot, way > 0);
    else spot = all.go(here, move, { count: times });
    if (typeof spot === "number") {
      const { line, column, block } = all.place(spot);
      if (block !== undefined) {
        red = { at: spot };
        return showRemoved();
      }
      spot = EditorSelection.cursor(view.state.doc.line(line).from + column);
    }
    red = undefined;
    // A jump may land under a fold: it opens.
    const jumped = !way && !["left", "right", "lineStart", "lineText", "lineEnd"].includes(move);
    view.dispatch({
      selection: EditorSelection.create([spot]),
      effects: [
        ...(jumped ? [uncollapseUnchanged.of(view.lineBlockAt(spot.head).from)] : []),
        EditorView.scrollIntoView(spot.head, { yMargin: 72 }),
      ],
    });
    paint();
  }

  /** A command of Vim's on the code; `false` if there was nothing for it to do. */
  function vim(command: Command) {
    const { doc, selection } = view.state;
    // Scrolled away from a removed line: as in the file, it goes on from what is on screen.
    if (red && red.anchor === undefined && !arriving) {
      const box = removedLine(red.at)?.getBoundingClientRect();
      const area = view.scrollDOM.getBoundingClientRect();
      if (!box || box.bottom < area.top || box.top > area.bottom) leaveRemoved();
    }
    let head = visual?.head ?? selection.main.head;
    const select = (anchor: number, to: number, effects: StateEffect<unknown>[] = []) => {
      let range = EditorSelection.range(anchor, to);
      if (visual?.lines) {
        const [from, end] = [doc.lineAt(Math.min(anchor, to)).from, doc.lineAt(Math.max(anchor, to)).to];
        range = EditorSelection.range(from, end);
      }
      view.dispatch({ selection: range, effects: [...effects, EditorView.scrollIntoView(to, { yMargin: 72 })] });
    };
    if ("select" in command) {
      if (red) {
        if (command.select === "none" && red.anchor === undefined) return false;
        if (command.select === "none") red.anchor = undefined;
        else red = { at: red.at, anchor: red.anchor ?? red.at, lines: command.select === "lines" };
        paint();
      } else if (command.select === "none") {
        if (!visual && selection.main.empty) return false;
        visual = undefined;
        view.dispatch({ selection: { anchor: head } });
      } else {
        const lines = command.select === "lines";
        visual = { lines, anchor: visual?.anchor ?? head, head };
        select(visual.anchor, head);
      }
      return true;
    }
    if (!("move" in command)) {
      if (command.run !== "copy") return false;
      if (red) {
        if (red.anchor === undefined) return false;
        const { from, to } = picked(red);
        navigator.clipboard.writeText(shown().text.sliceString(from, to));
        red = { at: from };
        paint();
        return true;
      }
      if (selection.main.empty) return false;
      navigator.clipboard.writeText(view.state.sliceDoc(selection.main.from, selection.main.to));
      visual = undefined;
      view.dispatch({ selection: { anchor: selection.main.from } });
      return true;
    }
    const { move } = command;
    // Scrolled away from the caret: it goes on from what is on screen.
    const seen = view.coordsAtPos(head);
    const area = view.scrollDOM.getBoundingClientRect();
    if (!red && !visual && (!seen || seen.bottom < area.top || seen.top > area.bottom)) {
      head = view.lineBlockAtHeight(view.scrollDOM.scrollTop - view.documentPadding.top + 4).from;
    }
    // A selection of the file's lines goes past the removed ones: they are not in it.
    if (!visual) {
      walk(move, command.count, head);
      return true;
    }
    const last = doc.line(Math.max(1, count));
    const times = command.count ?? 1;
    const line = doc.lineAt(head);
    let to: number;
    if (visual.lines && (move === "down" || move === "up")) {
      // By the file's lines: a row down inside a wrapped one would select nothing more.
      to = motion(doc, head, move, { count: times, last: last.number });
    } else if (move === "down" || move === "up" || move === "halfDown" || move === "halfUp") {
      let range = EditorSelection.cursor(head, undefined, undefined, selection.main.goalColumn);
      for (let i = 0; i < (move.startsWith("half") ? half() : times); i++) {
        range = view.moveVertically(range, move === "down" || move === "halfDown");
      }
      to = range.head;
    } else to = motion(doc, head, move, { count: command.count, last: last.number });
    visual.head = to;
    // A jump may land under a fold: it opens.
    const jumped = !["down", "up", "halfDown", "halfUp", "left", "right"].includes(move) && to !== line.from;
    select(visual.anchor, to, jumped ? [uncollapseUnchanged.of(view.lineBlockAt(to).from)] : []);
    return true;
  }

  const view = new EditorView({
    parent,
    doc: current,
    extensions: [
      // Git ends lines at "\n" only; a lone "\r" must not split one.
      EditorState.lineSeparator.of("\n"),
      EditorState.readOnly.of(true),
      EditorView.lineWrapping,
      look,
      selecting,
      EditorView.updateListener.of((update) => {
        if (update.selectionSet) {
          if (update.transactions.some((t) => t.isUserEvent("select"))) {
            visual = undefined;
            leaveRemoved();
          }
          const { from, to } = update.state.selection.main;
          const picked = selectedLines(update.state.doc, from, to);
          start.onselect?.(picked && { ...picked, removed: removedLines(diff, picked.first, picked.last) });
        }
        follow();
        if (sought || red) repaint();
      }),
      // The editor moves the caret itself: the browser stops short next to a folded bar.
      keymap.of(standardKeymap),
      start.blocks ? boxes : [],
      oldNumbers(original, phantom),
      lineNumbers({
        formatNumber: (n, state) => (phantom && n === state.doc.lines ? "" : String(n)),
      }),
      signs(),
      // Shown only with "Vim motions": see app.css.
      highlightActiveLineGutter(),
      syntaxHighlighting(colours),
      language.of([]),
      merged.of(merge()),
      phantom
        ? EditorView.decorations.of(
            Decoration.set(Decoration.line({ class: "cm-phantom" }).range(current.line(current.lines).from)),
          )
        : [],
    ],
  });

  // The library hides the whole margin from screen readers, and the boxes in it are not decoration.
  if (start.blocks) {
    const margin = view.dom.querySelector(".cm-gutters")!;
    margin.removeAttribute("aria-hidden");
    for (const column of margin.children) {
      if (!column.classList.contains("cm-review")) column.setAttribute("aria-hidden", "true");
    }
  }

  function position(): Position {
    const top = view.scrollDOM.getBoundingClientRect().top;
    // Only the lines near the screen are drawn, in order.
    for (const element of view.contentDOM.querySelectorAll<HTMLElement>(":scope > .cm-line:not(.cm-phantom)")) {
      const box = element.getBoundingClientRect();
      if (box.bottom > top + 1) {
        return { line: view.state.doc.lineAt(view.posAtDOM(element)).number, offset: box.top - top };
      }
    }
    return { scroll: view.scrollDOM.scrollTop };
  }

  function goTo(at: Position) {
    if ("scroll" in at) {
      view.scrollDOM.scrollTop = at.scroll;
      return;
    }
    const { from } = view.state.doc.line(Math.min(at.line, view.state.doc.lines));
    view.dispatch({
      effects: [
        // Folded away: the bar over it opens.
        uncollapseUnchanged.of(view.lineBlockAt(from).from),
        EditorView.scrollIntoView(from, { y: "start", yMargin: 0 }),
      ],
    });
    // Once the editor has drawn it, down to where it was.
    drawn(() => {
      const element = lineAt(from);
      if (!element) return;
      const top = view.scrollDOM.getBoundingClientRect().top;
      view.scrollDOM.scrollTop += element.getBoundingClientRect().top - top - at.offset;
    });
  }
  if (at) goTo(at);

  view.scrollDOM.addEventListener("scroll", () => {
    follow();
    if (sought || red) repaint();
  });
  // Removed lines are laid out late, and wrap anew with another width: the editor has to measure
  // them again, or the margin below them drifts.
  const resized = new ResizeObserver(() => {
    // shortcut: 6.x measures again only if the height of all the content changes, which it does not
    // in a file shorter than the view, so its own flag is set. Remove if the library observes them.
    (view as any).viewState.mustMeasureContent = true;
    view.requestMeasure();
    follow();
  });
  resized.observe(view.contentDOM);

  // On the document, and ahead of the editor: with every line folded away nothing is highlighted,
  // and a copy then goes to the page, not to the editor.
  function copy(event: ClipboardEvent) {
    // What is written in the Comment box is not the file's.
    if (event.target instanceof HTMLTextAreaElement) return;
    const selection = getSelection()!;
    // Something selected elsewhere in the app is not the file's.
    if (!selection.isCollapsed && !view.dom.contains(selection.anchorNode)) return;
    const nothing = selection.isCollapsed && view.state.selection.main.empty;
    // Part of a file: the editor's own copy.
    if (!wholeFile(view.state) && diff.newText !== "" && !nothing) return;
    // With nothing selected the editor would take the caret's line, or empty the clipboard.
    event.preventDefault();
    event.stopPropagation();
    // The whole file as it is. A deleted one has nothing, and leaves the clipboard alone.
    if (diff.newText !== "" && wholeFile(view.state)) {
      event.clipboardData?.setData("text/plain", diff.newText);
    }
  }
  document.addEventListener("copy", copy, true);
  document.addEventListener("cut", copy, true);

  // Something else is selected: the file stops being lit, so that only what gets copied is.
  function elsewhere() {
    const selection = getSelection()!;
    if (selection.isCollapsed || view.dom.contains(selection.anchorNode)) return;
    if (!wholeFile(view.state)) return;
    // Left focused, the editor would take the selection back.
    view.contentDOM.blur();
    view.dispatch({ selection: { anchor: 0 } });
  }
  document.addEventListener("selectionchange", elsewhere);

  // The language loads afterwards, so the text shows first.
  const name = path.split("/").at(-1)!.replace(/\.lock$/, ".toml").replace(/\.svelte$/, ".html");
  LanguageDescription.matchFilename(languages, name)
    ?.load()
    // Removed lines are an already drawn widget: they only get colours if the merge is redone.
    .then((support) => {
      if (view.dom.isConnected) {
        view.dispatch({ effects: [language.reconfigure(support), merged.reconfigure(merge())] });
        // The bars are drawn anew, closed.
        if (at) goTo(at);
      }
    });

  return {
    position,
    step,
    markBlock,
    setReviewed,
    search,
    reveal,
    focus: () => view.focus(),
    vim,
    setWhole(value: boolean) {
      whole = value;
      view.dispatch({ effects: merged.reconfigure(merge()) });
    },
    selectAll() {
      leaveRemoved();
      view.focus();
      selectAll(view);
    },
    destroy() {
      document.removeEventListener("copy", copy, true);
      document.removeEventListener("cut", copy, true);
      document.removeEventListener("selectionchange", elsewhere);
      cancelAnimationFrame(painting);
      cancelAnimationFrame(aligning);
      resized.disconnect();
      CSS.highlights.delete("found");
      CSS.highlights.delete("found-current");
      CSS.highlights.delete("vim-caret");
      CSS.highlights.delete("vim-picked");
      view.destroy();
    },
  };
}
