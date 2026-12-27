<!-- How many changed files are left out of the list, and which, each with its way back. -->
<script lang="ts">
  import { tick } from "svelte";

  type Props = {
    hidden: { file: { path: string }; rules: string[] }[];
    onstop: (rules: string[]) => void;
  };
  let { hidden, onstop }: Props = $props();
  let list: HTMLElement;

  /** A rule of a folder brings back all of it: the button names it. */
  const what = (rules: string[]) => rules.filter((rule) => rule.endsWith("/")).join(", ");
</script>

{#if hidden.length}
  <button class="count" popovertarget="ignored" data-mark={hidden.length}>{hidden.length} ignored</button>
{/if}
<div id="ignored" popover="auto" bind:this={list}>
  <h2>Ignored in Crivo</h2>
  <ul>
    {#each hidden as { file, rules } (file.path)}
      <li>
        <span>{file.path}</span>
        <button
          class="stop"
          aria-label="Stop ignoring {what(rules) || file.path}"
          onclick={async () => {
            onstop(rules);
            await tick();
            // Nothing left to show.
            if (!hidden.length) list.hidePopover();
          }}>Stop ignoring {what(rules)}</button
        >
      </li>
    {/each}
  </ul>
</div>

<style>
  .count {
    display: block;
    width: 100%;
    margin: 8px 0;
    padding: 2px 12px;
    border: none;
    background: none;
    color: var(--secondary);
    text-align: left;
  }

  /* With the map down to its dots, only the number. */
  @container (max-width: 879px) {
    .count {
      padding: 2px 0;
      font-size: 0;
      text-align: center;
    }

    .count::after {
      content: attr(data-mark);
      font-size: 13px;
    }
  }

  div {
    width: min(560px, 90vw);
    max-height: 70vh;
    padding: 16px 24px;
    border: 1px solid var(--separator);
    border-radius: 7px;
    background: var(--sheet);
    color: var(--text);
  }

  h2 {
    margin: 0 0 8px;
    font-size: 14px;
    font-weight: normal;
  }

  ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  li {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 16px;
    padding: 4px 0;
  }

  span {
    min-width: 0;
    overflow-wrap: anywhere;
    font: 13.5px "IBM Plex Mono", monospace;
  }

  .stop {
    flex: none;
    max-width: 50%;
    padding: 2px 10px;
    border: 1px solid var(--route);
    border-radius: 5px;
    background: none;
    color: inherit;
    overflow-wrap: anywhere;
  }
</style>
