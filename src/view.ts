// The diff view: @codemirror/merge showing Git's blocks (ADR 0005).
// Ported from prototipo/medicao/cm.js, on the branch prototype/vista-de-diffs.
import { selectAll, standardKeymap } from "@codemirror/commands";
import { HighlightStyle, LanguageDescription, syntaxHighlighting } from "@codemirror/language";
import { languages } from "@codemirror/language-data";
import { Change, Chunk, getChunks, uncollapseUnchanged, unifiedMergeView } from "@codemirror/merge";
import { Compartment, EditorSelection, EditorState, StateEffect, Text, type Extension } from "@codemirror/state";
import { Decoration, EditorView, gutter, GutterMarker, keymap, lineNumbers } from "@codemirror/view";
import { tags } from "@lezer/highlight";
import { onScreen } from "./blocks";
import type { readDiff } from "./diff";
import { positions, type Match } from "./find";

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
    border: "2px solid var(--text)",
    pointerEvents: "none",
    zIndex: "300",
  },
  ".cm-scroller": { fontFamily: '"IBM Plex Mono", monospace', fontSize: "14.5px", lineHeight: "24px" },
  ".cm-content": { caretColor: "var(--text)" },
  ".cm-gutters": { backgroundColor: "var(--background)", color: "var(--dimmed)", border: "none" },
  ".cm-gutterElement": { whiteSpace: "pre", textAlign: "right", paddingLeft: "8px" },
  // Fixed widths, so that the code always starts at the same place, whatever a column holds.
  ".cm-old-numbers, .cm-lineNumbers": { width: "calc(var(--digits) * 1ch + 8px)" },
  ".cm-signs": { width: "2ch" },
  ".cm-review": { width: "24px" },
  ".cm-review input": { margin: "5px 0 0", accentColor: "var(--text)" },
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
  ".cm-deletedChunk .cm-deletedLine": { contentVisibility: "auto", containIntrinsicSize: "auto 24px" },
  ".cm-collapsedLines": { background: "var(--open-file)", color: "var(--secondary)" },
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
    widgetMarker(view, _widget, block) {
      const c = removedAt(view, block.from);
      if (!c) return null;
      const first = original.lineAt(c.fromA).number;
      const count = linesBetween(original, c.fromA, c.toA);
      return new Mark(Array.from({ length: count }, (_, i) => first + i).join("\n"));
    },
  });
}

/** `+` or `−`, with the bar: the difference does not rest on colour alone. */
function signs(original: Text) {
  return gutter({
    class: "cm-signs",
    lineMarker(view, line) {
      const changed =
        view.state.doc.length &&
        getChunks(view.state)?.chunks.some((c) => line.from >= c.fromB && line.from < c.toB);
      return changed ? new Mark("+", "added") : null;
    },
    widgetMarker(view, _widget, block) {
      const c = removedAt(view, block.from);
      if (!c) return null;
      return new Mark(Array(linesBetween(original, c.fromA, c.toA)).fill("−").join("\n"), "removed");
    },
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
  } = {},
) {
  const original = Text.of(diff.oldDoc.split("\n"));
  const current = Text.of(diff.newDoc.split("\n"));
  // The last line is not one of the file's: hidden, and without a number.
  const phantom = diff.tail || diff.newDoc === "";
  const language = new Compartment();
  const merged = new Compartment();
  let whole = start.whole ?? false;
  // Both number columns have room for the longest number of either version, four digits at least.
  const longest = Math.max(original.lines, current.lines) - (diff.tail ? 1 : 0);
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
    /** Calls `then` for those of `lines`, in order down the page, that are on screen. */
    const onScreen = (lines: NodeListOf<Element>, then: (element: Element, index: number) => void) => {
      let low = 0;
      let high = lines.length;
      // The first one that does not end above the screen, found by halves.
      while (low < high) {
        const middle = (low + high) >> 1;
        if (lines[middle].getBoundingClientRect().bottom < area.top) low = middle + 1;
        else high = middle;
      }
      for (let i = low; i < lines.length && lines[i].getBoundingClientRect().top <= area.bottom; i++) then(lines[i], i);
    };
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
      onScreen(view.contentDOM.querySelectorAll(":scope > .cm-line:not(.cm-phantom)"), (element) =>
        light(element, false, view.state.doc.lineAt(view.posAtDOM(element)).number),
      );
      for (const chunk of view.contentDOM.querySelectorAll(".cm-deletedChunk")) {
        const removed = removedAt(view, view.posAtDOM(chunk));
        if (!removed) continue;
        const first = original.lineAt(removed.fromA).number;
        onScreen(chunk.querySelectorAll(".cm-deletedLine"), (element, i) => light(element, true, first + i));
      }
    }
    CSS.highlights.set("found", found);
    CSS.highlights.set("found-current", current);
  }
  const repaint = () => {
    cancelAnimationFrame(painting);
    painting = requestAnimationFrame(paint);
  };

  /** Once the editor has drawn what was just asked of it. */
  const drawn = (then: () => void) =>
    requestAnimationFrame(() => requestAnimationFrame(() => view.dom.isConnected && then()));

  /** Scrolls a long line until the characters `from`–`to` are on screen. */
  function sideways(line: Element | null | undefined, from: number, to: number) {
    const box = line && stretch(line, from, to)?.getBoundingClientRect();
    if (box) view.scrollDOM.scrollLeft += Math.max(0, box.right - view.scrollDOM.getBoundingClientRect().right + 40);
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
      sideways(line, match.from, match.to);
    });
  }

  /** Opens on a line of the new file, with the caret there and `text` lit. */
  function reveal(number: number, text: string) {
    const line = view.state.doc.line(Math.max(1, Math.min(number, view.state.doc.lines)));
    const first = positions(line.text, text)[0];
    sought = text;
    reached = first && { removed: false, line: line.number, from: first[0], to: first[1] };
    at = { line: line.number, offset: 72 };
    view.dispatch({ selection: { anchor: line.from + (first?.[0] ?? 0) } });
    view.focus();
    goTo(at);
    repaint();
    if (first) drawn(() => sideways(lineAt(line.from), first[0], first[1]));
  }

  const view = new EditorView({
    parent,
    doc: current,
    extensions: [
      // Git ends lines at "\n" only; a lone "\r" must not split one.
      EditorState.lineSeparator.of("\n"),
      EditorState.readOnly.of(true),
      look,
      selecting,
      EditorView.updateListener.of(() => sought && repaint()),
      // The editor moves the caret itself: the browser stops short next to a folded bar.
      keymap.of(standardKeymap),
      start.blocks ? boxes : [],
      oldNumbers(original, phantom),
      lineNumbers({
        formatNumber: (n, state) => (phantom && n === state.doc.lines ? "" : String(n)),
      }),
      signs(original),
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

  view.scrollDOM.addEventListener("scroll", () => sought && repaint());

  // On the document, and ahead of the editor: with every line folded away nothing is highlighted,
  // and a copy then goes to the page, not to the editor.
  function copy(event: ClipboardEvent) {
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
    setWhole(value: boolean) {
      whole = value;
      view.dispatch({ effects: merged.reconfigure(merge()) });
    },
    selectAll() {
      view.focus();
      selectAll(view);
    },
    destroy() {
      document.removeEventListener("copy", copy, true);
      document.removeEventListener("cut", copy, true);
      document.removeEventListener("selectionchange", elsewhere);
      cancelAnimationFrame(painting);
      CSS.highlights.delete("found");
      CSS.highlights.delete("found-current");
      view.destroy();
    },
  };
}
