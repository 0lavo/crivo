<script lang="ts">
  import Icon from "./Icon.svelte";
  import { getCurrentWindow } from "@tauri-apps/api/window";
  import type { Snippet } from "svelte";

  let {
    repository,
    busy,
    onopen,
    onclose,
    onsearch,
    notice,
    views,
  }: {
    repository?: { name: string; branch: string; main: string; root: string };
    busy: boolean;
    onopen: () => void;
    /** "Close project": back to the start screen. */
    onclose: () => void;
    onsearch: () => void;
    notice?: Snippet;
    /** What goes in the middle, with a project open. */
    views?: Snippet;
  } = $props();

  const window_ = getCurrentWindow();
</script>

<!-- The drag region moves the window, and a double click on it maximises; buttons do neither. -->
<header data-tauri-drag-region="deep">
  <div class="where">
    <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
      {#each [0, 1, 2, 3, 4, 5, 6, 7, 8] as i (i)}
        <circle
          cx={3 + 6 * (i % 3)}
          cy={3 + 6 * Math.floor(i / 3)}
          r={i === 4 || i === 5 ? 1.9 : 2.3}
          class={{ hole: i === 4 || i === 5 }}
        />
      {/each}
    </svg>
    {#if repository}
      <button class="quiet name" title="Open another folder (Ctrl+O)" onclick={onopen} disabled={busy}>
        <Icon name="folder" /><span>{repository.name}</span>
      </button>
      <h1 title={repository.root}>{repository.branch}</h1>
      <span class="compared">compared with {repository.main}</span>
      <button class="unload" aria-label="Close project" title="Close project" onclick={onclose} disabled={busy}>
        <Icon name="close" />
      </button>
    {/if}
  </div>
  <div class="middle">{@render views?.()}</div>
  <div class="right">
    {@render notice?.()}
    {#if repository}
      <button aria-keyshortcuts="Control+Shift+F" onclick={onsearch}><Icon name="search" /><span class="word">Search</span></button
      >
    {/if}
    <button class="icon" aria-label="Shortcuts" title="Shortcuts (?)" popovertarget="shortcuts" aria-keyshortcuts="?">
      <Icon name="keyboard" />
    </button>
    <button class="icon" aria-label="Settings" title="Settings" popovertarget="settings"><Icon name="settings" /></button>
    <div class="controls">
      <button class="quiet" aria-label="Minimize" onclick={() => window_.minimize()}>
        <svg width="10" height="10" aria-hidden="true"><path d="M0 5.5H10" /></svg>
      </button>
      <button class="quiet" aria-label="Maximize" onclick={() => window_.toggleMaximize()}>
        <svg width="10" height="10" aria-hidden="true"><path d="M.5.5h9v9h-9z" /></svg>
      </button>
      <button class="quiet close" aria-label="Close" onclick={() => window_.close()}>
        <svg width="10" height="10" aria-hidden="true"><path d="M0 0L10 10M10 0L0 10" /></svg>
      </button>
    </div>
  </div>
</header>

<style>
  /* The middle stays in the middle of the window while there is room on both sides. */
  header {
    display: grid;
    grid-template: 100% / minmax(0, 1fr) auto minmax(max-content, 1fr);
    align-items: center;
    gap: 16px;
    height: 46px;
    padding-left: 18px;
    white-space: nowrap;
    user-select: none;
  }

  .where,
  .right {
    display: flex;
    align-items: center;
    min-width: 0;
  }

  /* The left side gives way first: the buttons are never squeezed. */
  .where {
    gap: 14px;
  }

  .right {
    align-self: stretch;
    justify-content: flex-end;
    gap: 4px;
  }

  svg {
    flex: none;
    fill: var(--text);
  }

  circle {
    fill: var(--accent);
    stroke: var(--accent-edge);
  }

  circle.hole {
    fill: none;
    stroke: var(--route);
    stroke-width: 0.9;
  }

  h1,
  .name span,
  .compared {
    overflow: hidden;
    text-overflow: ellipsis;
  }

  h1 {
    margin: 0;
    font: 14px "IBM Plex Mono", monospace;
  }

  .name {
    display: flex;
    align-items: center;
    gap: 8px;
    height: 30px;
    padding: 0 8px;
    margin-left: -4px;
    color: var(--text);
    font-size: 14px;
  }

  .compared {
    color: var(--dimmed);
  }

  /* The project's name is the last to be cut, and what it is compared with the first. */
  .name {
    flex: none;
    max-width: 180px;
  }

  /* So much more than the branch that the branch does not give up even the fraction of a pixel
     that would cut it. */
  .compared {
    flex-shrink: 10000;
  }

  .unload,
  .right > button {
    display: flex;
    flex: none;
    align-items: center;
    justify-content: center;
    gap: 8px;
    height: 30px;
  }

  .unload,
  .right > .icon {
    width: 30px;
    padding: 0;
    color: var(--secondary);
  }

  /* Narrower than the window can be made: only when zoomed in. The words give way, and the
     project's name is cut, before anything lies on anything else. */
  @media (max-width: 799px) {
    header {
      gap: 8px;
      padding-left: 8px;
    }

    .where {
      gap: 8px;
      overflow: hidden;
    }

    .where > :global(svg),
    .compared {
      display: none;
    }

    .name {
      flex: 0 1 auto;
      min-width: 0;
      margin-left: 0;
    }

    .right > button {
      width: 30px;
      padding: 0;
    }

    /* Still there to be read out. */
    .word {
      position: absolute;
      overflow: hidden;
      width: 1px;
      height: 1px;
      clip-path: inset(50%);
    }
  }

  .controls {
    display: flex;
    align-self: stretch;
    margin-left: 8px;
  }

  .controls button {
    width: 46px;
    padding: 0;
    border-radius: 0;
  }

  .controls svg {
    fill: none;
    stroke: var(--secondary);
  }

  .close:hover {
    background: #c42b1c;
  }

  .close:hover svg {
    stroke: #fff;
  }

</style>
