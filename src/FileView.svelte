<script module lang="ts">
  import type { Position } from "./view";

  /** What a refresh keeps of the open file: `text` is the new file that `at` counts lines in. */
  export type Kept = { path: string; opened: boolean; whole: boolean; text: string; at?: Position };
</script>

<script lang="ts">
  import { tick, untrack } from "svelte";
  import { readDiff } from "./diff";
  import { startsClosed, type ChangedFile } from "./files";
  import { findInDiff, nearestLine, type Match } from "./find";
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
  };
  let { file, reason, offMap, footer, kept, blocks, onblock }: Props = $props();

  const diff = $derived(file.diff && readDiff(file.diff.old, file.diff.patch));
  const added = $derived(diff?.changes.reduce((sum, c) => sum + c.toB - c.fromB, 0));
  const removed = $derived(diff?.changes.reduce((sum, c) => sum + c.toA - c.fromA, 0));
  let opened = $state(untrack(() => kept?.opened ?? false));
  const closed = $derived(diff && !opened && startsClosed(file.path, added! + removed!));
  /** Not part of the diff: a search result, only to read. */
  const unchanged = $derived(file.status === "unchanged");
  const slash = $derived(file.path.lastIndexOf("/") + 1);
  const done = $derived(blocks?.filter(Boolean).length ?? 0);
  let whole = $state(untrack(() => kept?.whole ?? false));
  let shown: ReturnType<typeof showDiff> | undefined;
  let show = $state<HTMLButtonElement>();
  let panel: HTMLElement;

  let finding = $state(false);
  let query = $state("");
  let matches = $state.raw<Match[]>([]);
  let current = $state(0);
  let box = $state<HTMLInputElement>();

  export function selectAll() {
    shown?.selectAll();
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
    await tick();
    shown?.reveal(nearestLine(diff.newText, line, content), text);
  }

  /** So that the keyboard reads on: the code, or the button that shows it, or else the file. */
  export function focus() {
    if (shown) shown.focus();
    else (show ?? panel).focus();
  }

  export function keep(): Kept {
    const at = shown?.position();
    return { path: file.path, opened: Boolean(shown), whole, text: diff?.newText ?? "", at };
  }

  /** How to draw the editor: where the reading was, in the text as it is now. */
  function start(text: string) {
    const at = kept?.at;
    return {
      blocks: blocks?.length ? { reviewed: blocks, onmark: onblock! } : undefined,
      whole: unchanged || whole,
      at: at && "line" in at ? { line: sameLine(kept!.text, text, at.line), offset: at.offset } : at,
    };
  }
</script>

<section aria-label={file.path} tabindex="-1" bind:this={panel}>
  <header>
    <div class="line">
      <h2><span class="folder">{file.path.slice(0, slash)}</span>{file.path.slice(slash)}</h2>
      <span class="status">{file.status}{file.old_path ? ` from ${file.old_path}` : ""}</span>
      {#if !unchanged && diff}
        <span class="added">+{added}</span>
        <span class="removed">−{removed}</span>
      {/if}
      {#if !unchanged && diff && !closed}
        <button
          class="whole"
          aria-pressed={whole}
          onclick={() => {
            whole = !whole;
            shown?.setWhole(whole);
          }}>Whole file</button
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
  {#if footer}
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
          class="quiet"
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
    padding: 16px 30px;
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

  h2 {
    margin: 0;
    font: 13.5px/24px "IBM Plex Mono", monospace;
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

  .whole {
    align-self: center;
    height: 30px;
    margin-left: auto;
    padding: 0 12px;
    border: 1px solid var(--route);
    border-radius: 6px;
    background: none;
    color: inherit;
  }

  .whole[aria-pressed="true"] {
    background: var(--chosen);
  }

  /* The largest text of the header: why the file changed comes before how. */
  .reason {
    max-width: 46ch;
    margin: 8px 0 0;
    padding: 0;
    color: var(--text);
    font: clamp(21px, 1.4vw, 27px)/1.3 "Source Serif 4", serif;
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
    height: 38px;
    padding: 0 16px;
    border-radius: 7px;
  }

  .review {
    display: flex;
    align-items: center;
    gap: 12px;
  }

  .review:disabled {
    opacity: 0.6;
  }

  kbd {
    font: 12.5px "IBM Plex Mono", monospace;
  }

  .editor {
    flex: 1;
    min-height: 0;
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
    font: 14.5px "IBM Plex Mono", monospace;
  }

  p {
    padding: 0 12px;
    color: var(--secondary);
  }
</style>
