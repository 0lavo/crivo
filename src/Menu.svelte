<!-- A menu at a point of the window: opened by the right button, Shift+F10, the Menu key or a
     button. Escape and a click outside close it, and the focus goes back to what had it. -->
<script lang="ts">
  import { tick } from "svelte";

  type Item = { label: string; onpick: () => void };

  let { label }: { label: string } = $props();
  let menu: HTMLElement;
  let items = $state.raw<Item[]>([]);
  let at = $state.raw({ x: 0, y: 0 });

  /** Shows `next` at the pointer, or under `from` when there is none. */
  export async function show(next: Item[], from: Element, point?: { x: number; y: number }) {
    const box = from.getBoundingClientRect();
    items = next;
    at = point?.x || point?.y ? point : { x: box.left, y: box.bottom };
    await tick();
    menu.showPopover();
    // Kept inside the window.
    at = {
      x: Math.max(4, Math.min(at.x, innerWidth - menu.offsetWidth - 4)),
      y: Math.max(4, Math.min(at.y, innerHeight - menu.offsetHeight - 4)),
    };
    menu.querySelector("button")?.focus();
  }

  function move(event: KeyboardEvent) {
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const buttons = [...menu.querySelectorAll("button")];
    const next = buttons.indexOf(document.activeElement as HTMLButtonElement) + step;
    buttons[(next + buttons.length) % buttons.length]?.focus();
  }
</script>

<!-- svelte-ignore a11y_interactive_supports_focus -->
<div popover="auto" role="menu" aria-label={label} bind:this={menu} onkeydown={move} style:left="{at.x}px" style:top="{at.y}px">
  {#each items as item (item.label)}
    <button
      role="menuitem"
      onclick={() => {
        // First: what was picked may move the focus somewhere else.
        menu.hidePopover();
        item.onpick();
      }}>{item.label}</button
    >
  {/each}
</div>

<style>
  div {
    position: fixed;
    inset: auto;
    max-width: 360px;
    margin: 0;
    padding: 4px;
    border: 1px solid var(--separator);
    border-radius: 7px;
    background: var(--sheet);
    color: var(--text);
  }

  button {
    display: block;
    width: 100%;
    padding: 6px 12px;
    border: none;
    border-radius: 4px;
    background: none;
    color: inherit;
    text-align: left;
    overflow-wrap: anywhere;
  }

  button:hover,
  button:focus-visible {
    background: var(--open-file);
  }
</style>
