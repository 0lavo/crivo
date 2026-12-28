<!-- The project view. One row is reached by Tab; the arrows go from there. -->
<script lang="ts">
  import { tick } from "svelte";
  import { move, rows } from "./tree";

  let {
    paths,
    selected,
    onopen,
  }: {
    paths: string[];
    /** The path of the open file. */
    selected?: string;
    onopen: (path: string) => void;
  } = $props();

  // `raw`: replaced, never changed.
  let open = $state.raw(new Set<string>());
  let at = $state("");
  let box: HTMLElement;
  const list = $derived(rows(paths, open));
  const reached = $derived(
    list.some((row) => row.path === at) ? at : (list.find((row) => row.path === selected) ?? list[0])?.path,
  );

  function toggle(path: string) {
    const next = new Set(open);
    if (!next.delete(path)) next.add(path);
    open = next;
  }

  async function keys(event: KeyboardEvent, path: string) {
    if (event.ctrlKey || event.altKey || event.metaKey) return;
    const done = move(list, path, event.key);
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
      tabindex={row.path === reached ? 0 : -1}
      style:padding-left="{12 + row.depth * 14}px"
      onfocus={() => (at = row.path)}
      onclick={() => (row.folder ? toggle(row.path) : onopen(row.path))}
      onkeydown={(event) => keys(event, row.path)}
    >
      <span aria-hidden="true">{row.folder ? (row.open ? "▾" : "▸") : ""}</span>{row.name}
    </button>
  {/each}
</div>

<style>
  button {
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

  span {
    flex: none;
    width: 16px;
    color: var(--secondary);
  }
</style>
