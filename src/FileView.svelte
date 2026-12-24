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
    reviewed: boolean;
    onmark: (reviewed: boolean) => void;
    /** Read once, when the file is drawn after a refresh. */
    kept?: Kept;
    /** Which of the file's blocks are reviewed. */
    blocks?: boolean[];
    onblock?: (index: number, reviewed: boolean) => void;
  };
  let { file, reason, reviewed, onmark, kept, blocks, onblock }: Props = $props();

  const diff = $derived(file.diff && readDiff(file.diff.old, file.diff.patch));
  const added = $derived(diff?.changes.reduce((sum, c) => sum + c.toB - c.fromB, 0));
  const removed = $derived(diff?.changes.reduce((sum, c) => sum + c.toA - c.fromA, 0));
  let opened = $state(untrack(() => kept?.opened ?? false));
  const closed = $derived(diff && !opened && startsClosed(file.path, added! + removed!));
  /** Not part of the diff: a search result, only to read. */
  const unchanged = $derived(file.status === "unchanged");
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
    <h2>{file.path}</h2>
    <span class="status">{file.status}{file.old_path ? ` from ${file.old_path}` : ""}</span>
    {#if !unchanged}
      {#if diff}
        <span class="added">+{added}</span>
        <span class="removed">−{removed}</span>
      {/if}
      <div class="actions">
        {#if diff && !closed}
          <button
            aria-pressed={whole}
            onclick={() => {
              whole = !whole;
              shown?.setWhole(whole);
            }}>Whole file</button
          >
        {/if}
        <label>
          <input type="checkbox" checked={reviewed} onchange={(event) => onmark(event.currentTarget.checked)} />
          Mark file reviewed
        </label>
      </div>
    {/if}
    {#if reason}<p class="reason">{reason}</p>{/if}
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
</section>

<style>
  section {
    display: flex;
    flex-direction: column;
    min-width: 0;
    min-height: 0;
  }

  header {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 4px 12px;
    padding: 8px 12px;
    border-bottom: 1px solid var(--separator);
  }

  h2 {
    margin: 0;
    font: 14.5px/24px "IBM Plex Mono", monospace;
    overflow-wrap: anywhere;
  }

  .status {
    color: var(--secondary);
  }

  .added {
    color: var(--added-sign);
  }

  .removed {
    color: var(--removed-sign);
  }

  .actions {
    display: flex;
    align-items: center;
    gap: 16px;
    margin-left: auto;
  }

  label {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  input {
    accent-color: var(--text);
  }

  .reason {
    flex-basis: 100%;
    margin: 0;
    padding: 0;
    color: var(--text);
    font: 19px/1.45 "Source Serif 4", serif;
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
