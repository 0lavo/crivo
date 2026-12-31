<!-- The project view. One row is reached by Tab; the arrows go from there. -->
<script lang="ts">
  import { tick } from "svelte";
  import { move, rows, type Entry } from "./tree";

  let {
    folders,
    changed,
    selected,
    onopen,
    onexpand,
  }: {
    /** What was read from disk, by folder. */
    folders: Map<string, Entry[]>;
    /** The status of each changed file, by path. */
    changed: Map<string, string>;
    /** The path of the open file. */
    selected?: string;
    onopen: (path: string) => void;
    /** A folder that is being opened, to be read. */
    onexpand: (path: string) => void;
  } = $props();

  // `raw`: replaced, never changed.
  let open = $state.raw(new Set<string>());
  let at = $state("");
  let box: HTMLElement;
  const list = $derived(rows(folders, open, changed));
  const reached = $derived(
    list.some((row) => row.path === at) ? at : (list.find((row) => row.path === selected) ?? list[0])?.path,
  );

  function toggle(path: string) {
    const next = new Set(open);
    if (!next.delete(path)) {
      next.add(path);
      onexpand(path);
    }
    open = next;
  }

  async function keys(event: KeyboardEvent, path: string) {
    if (event.ctrlKey || event.altKey || event.metaKey) return;
    const arrows: Record<string, string> = { h: "ArrowLeft", j: "ArrowDown", k: "ArrowUp", l: "ArrowRight" };
    const vim = document.documentElement.hasAttribute("data-vim");
    const done = move(list, path, (vim && arrows[event.key]) || event.key);
    if (!done) return;
    event.preventDefault();
    if (done.toggle) toggle(done.toggle);
    at = done.focus;
    await tick();
    box.querySelector<HTMLElement>('[tabindex="0"]')?.focus();
  }
</script>

<div role="tree" aria-label="Project" bind:this={box}>
  {#each list as row (row.path)}
    <button
      role="treeitem"
      aria-level={row.depth + 1}
      aria-expanded={row.folder ? row.open : undefined}
      aria-selected={row.path === selected}
      aria-disabled={row.outside || undefined}
      class={{ gitignored: row.gitignored }}
      tabindex={row.path === reached ? 0 : -1}
      style:padding-left="{12 + row.depth * 14}px"
      onfocus={() => (at = row.path)}
      onclick={() => (row.folder ? toggle(row.path) : !row.outside && onopen(row.path))}
      onkeydown={(event) => keys(event, row.path)}
    >
      <span class="turn" aria-hidden="true">{row.folder ? (row.open ? "▾" : "▸") : ""}</span>{row.name}
      {#if row.outside}
        <span class="status">link outside</span>
      {:else if row.gitignored}
        <span class="unseen">gitignored</span>
      {/if}
      {#if row.change}
        <!-- The dot says it to the eye; the word, to a screen reader, and to both unless it only changed. -->
        <span class="dot" aria-hidden="true"></span><span class={["status", row.change === "changed" && "unseen"]}>{row.change}</span>
      {/if}
    </button>
  {/each}
</div>

<style>
  button {
    /* The word only a screen reader gets is placed in its row, not in the page. */
    position: relative;
    display: flex;
    width: 100%;
    min-height: 26px;
    padding: 1px 12px;
    border: none;
    border-radius: 0;
    background: none;
    color: inherit;
    font: 14px/24px "IBM Plex Mono", monospace;
    text-align: left;
    overflow-wrap: anywhere;
  }

  button[aria-selected="true"] {
    background: var(--open-file);
  }

  .gitignored {
    color: var(--secondary);
  }

  .turn {
    flex: none;
    width: 16px;
    color: var(--secondary);
  }

  .dot {
    flex: none;
    align-self: center;
    width: 6px;
    height: 6px;
    margin-left: 8px;
    border-radius: 50%;
    background: var(--text);
  }

  .status {
    margin-left: 8px;
    color: var(--secondary);
    font: 13px/24px "IBM Plex Sans", sans-serif;
  }

  .unseen {
    position: absolute;
    overflow: hidden;
    width: 1px;
    height: 1px;
    clip-path: inset(50%);
  }
</style>
