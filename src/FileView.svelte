<script module lang="ts">
  import type { Position } from "./view";

  /** What a refresh keeps of the open file: `text` is the new file that `at` counts lines in. */
  export type Kept = { path: string; opened: boolean; whole: boolean; text: string; at?: Position };
</script>

<script lang="ts">
  import { tick, untrack } from "svelte";
  import { readDiff } from "./diff";
  import { startsClosed, type ChangedFile } from "./files";
  import { sameLine } from "./position";
  import { showDiff } from "./view";

  type Props = {
    file: ChangedFile;
    reason?: string | null;
    reviewed: boolean;
    onmark: (reviewed: boolean) => void;
    /** Read once, when the file is drawn after a refresh. */
    kept?: Kept;
  };
  let { file, reason, reviewed, onmark, kept }: Props = $props();

  const diff = $derived(file.diff && readDiff(file.diff.old, file.diff.patch));
  const added = $derived(diff?.changes.reduce((sum, c) => sum + c.toB - c.fromB, 0));
  const removed = $derived(diff?.changes.reduce((sum, c) => sum + c.toA - c.fromA, 0));
  let opened = $state(untrack(() => kept?.opened ?? false));
  const closed = $derived(diff && !opened && startsClosed(file.path, added! + removed!));
  let whole = $state(untrack(() => kept?.whole ?? false));
  let shown: ReturnType<typeof showDiff> | undefined;
  let show = $state<HTMLButtonElement>();
  let panel: HTMLElement;

  export function selectAll() {
    shown?.selectAll();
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
      whole,
      at: at && "line" in at ? { line: sameLine(kept!.text, text, at.line), offset: at.offset } : at,
    };
  }
</script>

<section aria-label={file.path} tabindex="-1" bind:this={panel}>
  <header>
    <h2>{file.path}</h2>
    <span class="status">{file.status}{file.old_path ? ` from ${file.old_path}` : ""}</span>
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
    {#if reason}<p class="reason">{reason}</p>{/if}
  </header>
  {#if closed}
    <p>
      <button
        bind:this={show}
        onclick={() => {
          opened = true;
          // The button goes away, and the focus would go with it.
          tick().then(focus);
        }}>show</button
      >
    </p>
  {:else if diff}
    <div
      class="editor"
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

  p {
    padding: 0 12px;
    color: var(--secondary);
  }
</style>
