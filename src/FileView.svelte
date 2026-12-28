<script module lang="ts">
  import Icon from "./Icon.svelte";
  import type { Position } from "./view";

  /** What a refresh keeps of the open file: `text` is the new file that `at` counts lines in.
      With `preview`, `at` is how far the formatted page was scrolled. */
  export type Kept = { path: string; opened: boolean; whole: boolean; preview: boolean; text: string; at?: Position };
</script>

<script lang="ts">
  import { tick, untrack } from "svelte";
  import { commentText, elsewhere, reopened, type Draft, type Picked } from "./comment";
  import { readDiff } from "./diff";
  import { startsClosed, type ChangedFile } from "./files";
  import { findInDiff, nearestLine, type Match } from "./find";
  import Markdown from "./Markdown.svelte";
  import Outline from "./Outline.svelte";
  import { isMarkdown, startsInPreview } from "./markdown";
  import { nameParts } from "./paths";
  import { sameLine } from "./position";
  import { showDiff } from "./view";

  type Props = {
    file: ChangedFile;
    reason?: string | null;
    /** There is a diff map, and it says nothing about this file. */
    offMap?: boolean;
    /** What is under a file of the diff; nothing for one that is only read. */
    footer?: {
      button: "Mark reviewed" | "Next file" | "All reviewed";
      next?: string;
      busy: boolean;
      reviewed: boolean;
      /** The same as R. */
      onreview: () => void;
      onunmark: () => void;
    };
    /** Read once, when the file is drawn after a refresh. */
    kept?: Kept;
    /** Which of the file's blocks are reviewed. */
    blocks?: boolean[];
    onblock?: (index: number, reviewed: boolean) => void;
    /** Why a Comment cannot be pasted now; nothing when it can. */
    blocked?: string;
    /** Half-written Comments by path, kept while the view is not on screen. */
    drafts: Map<string, Draft>;
    /** Pastes it into Claude Code; `false` if it was not ready to take it. */
    oncomment: (text: string) => boolean;
  };
  let { file, reason, offMap, footer, kept, blocks, onblock, blocked, drafts, oncomment }: Props = $props();

  const diff = $derived(file.diff && readDiff(file.diff.old, file.diff.patch));
  const added = $derived(diff?.changes.reduce((sum, c) => sum + c.toB - c.fromB, 0));
  const removed = $derived(diff?.changes.reduce((sum, c) => sum + c.toA - c.fromA, 0));
  let opened = $state(untrack(() => kept?.opened ?? false));
  // Asked once: pasted or dropped, the Comment must not close the file again.
  const drafted = untrack(() => drafts.has(file.path));
  const closed = $derived(diff && !opened && startsClosed(file.path, added! + removed!, drafted));
  /** Not part of the diff: a search result, only to read. */
  const unchanged = $derived(file.status === "unchanged");
  const name = $derived(nameParts(file.path));
  const done = $derived(blocks?.filter(Boolean).length ?? 0);
  let whole = $state(untrack(() => kept?.whole ?? false));
  let shown = $state.raw<ReturnType<typeof showDiff>>();
  let show = $state<HTMLButtonElement>();
  let panel: HTMLElement;

  let finding = $state(false);
  let query = $state("");
  let matches = $state.raw<Match[]>([]);
  let current = $state(0);
  let box = $state<HTMLInputElement>();

  let picked = $state.raw<Picked>();
  // Another file or a refresh makes a new view. If the lines changed, the text waits for the next box.
  const saved = untrack(() => drafts.get(file.path));
  /** The lines the open box is about: the caret may move on while it is written. */
  let about = $state.raw(untrack(() => saved && diff ? reopened(saved.about, diff) : undefined));
  let draft = $state(saved?.text ?? "");
  let refused = $state(false);
  let note = $state<HTMLTextAreaElement>();
  /** Holds the box, and is moved into the code, under the lines it is about. */
  let holder = $state<HTMLElement>();

  let preview = $state(untrack(() => kept?.preview ?? startsInPreview(file.path, file.status, drafts.has(file.path))));
  /** A deleted file has no page to show. */
  const markdown = $derived(isMarkdown(file.path) && Boolean(diff?.newText));
  const previewing = $derived(preview && markdown);
  let page = $state<HTMLElement | null>();
  /** Where the reading was in each, before going to the other. */
  let left: { source?: Position; page?: number } = {};

  /** Whether the formatted page is on screen: it has no removed lines, so nothing is marked on it. */
  export function isPreviewing() {
    return previewing;
  }

  /** Opens the box on the selected lines. */
  export async function comment() {
    if (!picked || blocked) return;
    about = picked;
    refused = false;
    await tick();
    shown?.showBox(() => note?.focus({ preventScroll: true }));
  }

  /** Whether there was a box to close; what was written is dropped. */
  export function closeComment() {
    // Out of sight in the preview: it is kept for the source.
    if (!about || previewing) return false;
    // Scrolled away, what was written is not dropped unseen: the box is shown first.
    if (draft && shown && !shown.boxInSight()) shown.showBox(() => note?.focus({ preventScroll: true }));
    else drop();
    return true;
  }

  function drop() {
    about = undefined;
    draft = "";
    drafts.delete(file.path);
    focus();
  }

  /** Coming back to a half-written Comment, the file opens on it; a Refresh keeps the place. */
  let arriving = untrack(() => Boolean(saved) && !kept);
  $effect(() => {
    if (!shown) return;
    shown.setBox(about && holder, about?.last ?? 0);
    if (arriving && about && holder) {
      arriving = false;
      // The keyboard stays where it is.
      shown.showBox(() => {});
    }
  });

  $effect(() => {
    if (!about) return;
    if (draft) drafts.set(file.path, { about, text: draft });
    else drafts.delete(file.path);
  });

  function send() {
    if (!draft.trim() || blocked) return;
    refused = !oncomment(commentText(file.path, about!, draft));
    if (!refused) drop();
  }

  export function selectAll() {
    if (page) getSelection()!.selectAllChildren(page);
    else shown?.selectAll();
  }

  export function stepBlock(by: 1 | -1) {
    shown?.step(by);
  }

  export function markBlock() {
    shown?.markBlock();
  }

  // The marks also change from outside the editor: the file's own box, or R.
  $effect(() => {
    if (blocks) shown?.setReviewed(blocks);
  });

  export async function find() {
    if (!diff) return;
    // Lines are searched in the source.
    if (previewing) {
      preview = false;
      await tick();
    }
    finding = true;
    seek();
    await tick();
    box?.select();
  }

  /** Whether there was a search to close. What a result of the repository lit goes out too. */
  export function closeFind() {
    shown?.search("");
    if (!finding) return false;
    finding = false;
    focus();
    return true;
  }

  function seek() {
    matches = diff && shown ? findInDiff(diff, query) : [];
    current = 0;
    shown?.search(query, matches[0]);
  }

  function step(by: 1 | -1) {
    if (!matches.length) return;
    current = (current + by + matches.length) % matches.length;
    shown?.search(query, matches[current]);
  }

  /** Opens on the line a search of the repository found. */
  export async function reveal(line: number, content: string, text: string) {
    if (!diff) return focus();
    opened = true;
    preview = false;
    await tick();
    shown?.reveal(nearestLine(diff.newText, line, content), text);
  }

  /** So that the keyboard reads on: the code, or the button that shows it, or else the file. */
  export function focus() {
    if (shown) shown.focus();
    else (page ?? show ?? panel).focus();
  }

  export function keep(): Kept {
    const at = page ? { scroll: page.scrollTop } : shown?.position();
    return { path: file.path, opened: Boolean(shown || page), whole, preview, text: diff?.newText ?? "", at };
  }

  /** How to draw the editor: where the reading was, in the text as it is now. */
  function start(text: string) {
    const held = kept?.preview ? undefined : kept?.at;
    // Left for the preview a moment ago: the same text, so the same line.
    const at = left.source ?? (held && "line" in held ? { line: sameLine(kept!.text, text, held.line), offset: held.offset } : held);
    return {
      blocks: blocks?.length ? { reviewed: blocks, onmark: onblock! } : undefined,
      whole: unchanged || whole,
      at,
      onselect: (lines: Picked | undefined) => {
        picked = lines;
        // The box gives way to the button for the new lines; what was written waits for the next box.
        if (about && elsewhere(about, lines)) about = undefined;
      },
    };
  }
</script>

<section aria-label={file.path} tabindex="-1" bind:this={panel}>
  <header>
    <div class="line">
      <h2><span class="folder">{#each name.folders as folder, i (i)}{folder}<wbr />{/each}</span><span class="file-name">{name.stem}<span class="extension">{name.extension}</span></span></h2>
      <span class="status">{file.status}{file.old_path ? ` from ${file.old_path}` : ""}</span>
      {#if !unchanged && diff}
        <span class="added">+{added}</span>
        <span class="removed">−{removed}</span>
      {/if}
      {#if markdown && !closed}
        <button
          class="toggle"
          aria-pressed={previewing}
          onclick={() => {
            if (previewing) left.page = page!.scrollTop;
            else left.source = shown?.position();
            preview = !previewing;
            // Both are about lines of the source.
            finding = false;
            picked = undefined;
          }}><Icon name="file" />Preview</button
        >
      {/if}
      {#if !unchanged && diff && !closed && !previewing}
        <button
          class="toggle"
          aria-pressed={whole}
          onclick={() => {
            whole = !whole;
            shown?.setWhole(whole);
          }}><Icon name="file" />Whole file</button
        >
      {/if}
    </div>
    {#if reason}
      <p class="reason">{reason}</p>
    {:else if offMap}
      <p class="reason none">The agent gave no reason for this change.</p>
    {/if}
  </header>
  {#if finding}
    <div class="anchor">
      <form
        class="find"
        role="search"
        onsubmit={(event) => {
          event.preventDefault();
          step(1);
        }}
      >
        <input
          bind:this={box}
          bind:value={query}
          oninput={seek}
          onkeydown={(event) => {
            if (event.key === "Enter" && event.shiftKey) {
              event.preventDefault();
              step(-1);
            }
          }}
          aria-label="Search this file"
          placeholder="Search this file"
        />
        <span role="status">
          {#if closed}
            Press "show" to search this file.
          {:else if query}
            {matches.length ? `${current + 1} of ${matches.length}` : "No results"}
          {/if}
        </span>
        <button type="button" onclick={() => step(-1)}>Previous</button>
        <button>Next</button>
        <button type="button" onclick={closeFind}>Close</button>
      </form>
    </div>
  {/if}
  {#if picked && !about}
    <div class="anchor">
      <!-- Pressed with the mouse, it must not take the selection away first. -->
      <button
        class="ask"
        aria-keyshortcuts="c"
        disabled={Boolean(blocked)}
        title={blocked}
        onpointerdown={(event) => event.preventDefault()}
        onclick={comment}>Comment <kbd aria-hidden="true">C</kbd></button
      >
    </div>
  {/if}
  <div class="parked">
    <div class="slot" bind:this={holder}>
      {#if about && !previewing}
        <form
          class="comment"
          aria-label="Comment for Claude Code"
          onsubmit={(event) => {
            event.preventDefault();
            send();
          }}
        >
          <label for="comment">
            {about.first === about.last ? `Line ${about.first}` : `Lines ${about.first}-${about.last}`}
          </label>
          <textarea
            id="comment"
            bind:this={note}
            bind:value={draft}
            placeholder="What should Claude Code change?"
            onkeydown={(event) => {
              if (event.key === "Escape") {
                event.preventDefault();
                event.stopPropagation();
                closeComment();
              } else if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
                event.preventDefault();
                send();
              }
            }}
          ></textarea>
          <div class="actions">
            <span role="status">
              {blocked ?? (refused ? "Claude Code is not ready for it yet." : "Enter pastes it; you send it.")}
            </span>
            <button type="button" onclick={closeComment}>Cancel</button>
            <button class="primary" disabled={Boolean(blocked) || !draft.trim()}>Paste</button>
          </div>
        </form>
      {/if}
    </div>
  </div>
  {#if closed}
    <p>
      <button
        bind:this={show}
        onclick={() => {
          opened = true;
          // The button goes away, and the focus would go with it.
          tick().then(async () => (finding ? find() : focus()));
        }}>show</button
      >
    </p>
  {:else if previewing}
    <div class="preview">
      {#if page}<Outline {page} text={diff!.newText} />{/if}
      <div
        class="page"
        tabindex="-1"
        bind:this={page}
        {@attach (node) => {
          const at = untrack(() => (kept?.preview ? kept.at : undefined));
          node.scrollTop = left.page ?? (at && "scroll" in at ? at.scroll : 0);
        }}
      >
        <Markdown text={diff!.newText} />
      </div>
    </div>
  {:else if diff}
    <div
      class={["editor", unchanged && "unchanged"]}
      {@attach (node) => {
        // Untracked: "Whole file" changes the editor, and must not make a new one.
        shown = untrack(() => showDiff(node, file.path, diff, start(diff.newText)));
        return () => {
          shown?.destroy();
          shown = undefined;
        };
      }}
    ></div>
  {:else if file.unreadable}
    <p>This file could not be read. Another program may be using it, or you may not have permission.</p>
  {:else}
    <p>binary</p>
  {/if}
  {#if footer && !previewing}
    <footer>
      <span class="count">
        {#if blocks?.length}{done} of {blocks.length} {blocks.length === 1 ? "block" : "blocks"} reviewed{/if}
      </span>
      <span class="next">
        {#if footer.next}
          Next: {footer.next}
        {:else}
          {footer.button === "All reviewed" ? "Everything is reviewed" : "This is the last one"}
        {/if}
      </span>
      {#if footer.reviewed}
        <button
          onclick={() => {
            footer.onunmark();
            focus();
          }}>Unmark</button
        >
      {/if}
      <!-- One button whatever it says, so that the focus stays on it. -->
      <button class="primary review" disabled={footer.busy || footer.button === "All reviewed"} onclick={footer.onreview}>
        {footer.button}
        <kbd aria-hidden="true">R</kbd>
      </button>
    </footer>
  {/if}
</section>

<style>
  section {
    display: flex;
    flex-direction: column;
    min-width: 0;
    min-height: 0;
  }

  header {
    padding: 12px 30px;
    border-bottom: 1px solid var(--separator);
  }

  .line {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 4px 14px;
    min-height: 30px;
    align-content: center;
  }

  /* It gives way before the buttons drop to a line of their own. */
  h2 {
    flex: 1 1 240px;
    min-width: 0;
    max-width: max-content;
    margin: 0;
    font: 14px/24px "IBM Plex Mono", monospace;
    overflow-wrap: anywhere;
  }

  .folder,
  .status {
    color: var(--secondary);
  }

  .added {
    color: var(--added-sign);
  }

  .removed {
    color: var(--removed-sign);
  }

  .toggle {
    display: flex;
    align-self: center;
    align-items: center;
    gap: 8px;
    height: 30px;
  }

  /* The first of them takes the buttons to the right edge. */
  .toggle:first-of-type {
    margin-left: auto;
  }

  .toggle[aria-pressed="true"] {
    border-color: var(--route);
    background: var(--chosen);
  }

  /* The largest text of the header: why the file changed comes before how. */
  .reason {
    max-width: 64ch;
    margin: 6px 0 0;
    padding: 0;
    color: var(--text);
    font: 17px/1.4 "Source Serif 4", serif;
    text-wrap: pretty;
  }

  .none {
    color: var(--secondary);
  }

  footer {
    display: flex;
    align-items: center;
    gap: 16px;
    padding: 12px 24px 12px 30px;
    border-top: 1px solid var(--separator);
    color: var(--secondary);
    white-space: nowrap;
  }

  /* The counts and the name give way; the buttons never. */
  .count,
  .next {
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .next {
    margin-left: auto;
    color: var(--dimmed);
  }

  footer button {
    flex: none;
    height: 36px;
    padding: 0 14px;
  }

  footer .review {
    display: flex;
    align-items: center;
    gap: 12px;
    padding-right: 8px;
  }

  .review:disabled {
    opacity: 0.6;
  }

  .editor,
  .preview {
    flex: 1;
    min-height: 0;
  }

  .preview {
    position: relative;
  }

  /* The left margin holds the dashes of the outline. */
  .page {
    box-sizing: border-box;
    height: 100%;
    overflow: auto;
    padding: 24px 30px 40px 56px;
  }

  /* The old numbers would repeat the new ones, and there are no signs. */
  .unchanged :global(.cm-old-numbers),
  .unchanged :global(.cm-signs) {
    /* The editor shows its columns with !important. */
    display: none !important;
  }

  /* Over the code, so that opening the search moves nothing. */
  .anchor {
    position: relative;
    z-index: 5;
    height: 0;
  }

  .ask {
    position: absolute;
    top: 4px;
    right: 20px;
  }

  /* Under the search, when both are open. */
  .anchor + .anchor > * {
    top: 52px;
  }

  .ask {
    height: 30px;
    padding: 0 12px;
    background: var(--open-file);
  }

  .parked {
    display: none;
  }

  /* Padding, not margin: the editor measures the box without its margins, and the line numbers under
     it would be off. */
  .slot {
    padding: 6px 20px 10px 0;
  }

  /* Inside the code, which is in the code's font and keeps every space. */
  .comment {
    max-width: 640px;
    border: 1px solid var(--separator);
    border-radius: 10px;
    background: var(--open-file);
    font: 13px/1.5 "IBM Plex Sans", sans-serif;
    white-space: normal;
  }

  .comment:has(textarea:focus) {
    border-color: var(--dimmed);
  }

  .comment label {
    display: block;
    padding: 8px 12px 0;
    color: var(--secondary);
  }

  /* No frame of its own: the card is it, and the caret says where the keyboard is. */
  .comment textarea {
    display: block;
    field-sizing: content;
    width: 100%;
    box-sizing: border-box;
    min-height: 3lh;
    max-height: 12lh;
    padding: 6px 12px;
    border: 0;
    outline: none;
    resize: none;
    background: transparent;
    color: var(--text);
    font: 14px/1.5 "IBM Plex Sans", sans-serif;
  }

  /* With the whole file selected, the editor hides the selection of everything in it. */
  .comment textarea::selection {
    background: Highlight;
    color: HighlightText;
  }

  .actions {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 0 8px 8px 12px;
  }

  .actions span {
    flex: 1;
    color: var(--secondary);
  }

  .comment button {
    height: 30px;
    padding: 0 12px;
  }

  .find {
    position: absolute;
    top: 4px;
    right: 20px;
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 4px 8px;
    border: 1px solid var(--text);
    background: var(--open-file);
    white-space: nowrap;
  }

  .find input {
    width: 24ch;
    padding: 2px 6px;
    border: 1px solid var(--separator);
    background: var(--background);
    color: inherit;
    font: 14px "IBM Plex Mono", monospace;
  }

  p {
    padding: 0 12px;
    color: var(--secondary);
  }
</style>
