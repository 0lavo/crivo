<script lang="ts">
  import Icon from "./Icon.svelte";
  import { ago, type Recent } from "./recent";

  let {
    recent,
    exists,
    busy,
    error,
    onopen,
    onremove,
  }: {
    recent: Recent[];
    /** Whether each project's folder is still there; not known yet, it is taken to be. */
    exists: boolean[];
    busy: boolean;
    error: string;
    onopen: (root?: string) => void;
    onremove: (root: string) => void;
  } = $props();

  // "crivo" on a grid of holes, rows 4 to 10 of 13.
  const rows = [
    "             #",
    "",
    " ####  # ##  #  #   #   ###",
    "#      ##    #  #   #  #   #",
    "#      #     #  #   #  #   #",
    "#      #     #   # #   #   #",
    " ####  #     #    #     ###",
  ];
  const dots = rows.flatMap((row, y) =>
    [...row].flatMap((hole, x) => (hole === "#" ? [{ x: 14 + 28 * x, y: 14 + 28 * (y + 3), delay: 300 + 18 * (x + y) }] : [])),
  );
  const name = (root: string) => root.split("/").filter(Boolean).at(-1);
</script>

<div class="start">
  <div class="sieve">
    <svg viewBox="0 0 3000 364" role="img" aria-label="crivo">
      <defs>
        <pattern id="holes" width="28" height="28" patternUnits="userSpaceOnUse">
          <circle class="hole" cx="14" cy="14" r="8" />
        </pattern>
      </defs>
      <rect width="3000" height="364" fill="url(#holes)" />
      {#each dots as { x, y, delay } (`${x}:${y}`)}
        <circle class="dot" cx={x} cy={y} r="9.5" style="animation-delay: {delay}ms" />
      {/each}
    </svg>
  </div>
  <div class="columns">
    <section class="intro">
      <h1>Read what your agent wrote.</h1>
      <p>
        Open a Git repository. Your agent runs on one side, and every change it makes appears on the other, in reading
        order, with the reason.
      </p>
      <div class="open">
        <button class="primary" aria-keyshortcuts="Control+O" onclick={() => onopen()} disabled={busy}>
          <Icon name="folder" />Open folder… <kbd>Ctrl+O</kbd>
        </button>
        <span>or drop a folder on this window</span>
      </div>
      {#if error}<p role="alert">{error}</p>{/if}
    </section>
    {#if recent.length}
      <section class="recent" aria-labelledby="recent-title">
        <h2 id="recent-title">Recent</h2>
        <ul>
          {#each recent as project, i (project.root)}
            <li class={{ missing: exists[i] === false }}>
              <button class="quiet" onclick={() => onopen(project.root)} disabled={busy || exists[i] === false}>
                <span class="project">{name(project.root)}</span>
                <span class="when">{ago(project.at, Date.now())}</span>
                <span class="path">{project.root.replaceAll("/", "\\")}</span>
                <span class="path branch">{project.branch}</span>
              </button>
              {#if exists[i] === false}
                <p>
                  This folder no longer exists.
                  <button onclick={() => onremove(project.root)}>Remove</button>
                </p>
              {/if}
            </li>
          {/each}
        </ul>
      </section>
    {/if}
  </div>
</div>

<style>
  .start {
    display: flex;
    flex-direction: column;
    justify-content: safe center;
    gap: clamp(32px, 6vh, 68px);
    min-height: 0;
    overflow: hidden auto;
    padding: 16px 0 16px clamp(40px, 7.3vw, 140px);
  }

  .sieve {
    flex: none;
    overflow: hidden;
  }

  svg {
    display: block;
    width: auto;
    height: clamp(180px, 33.7vh, 420px);
    aspect-ratio: 3000 / 364;
  }

  .hole {
    fill: none;
    stroke: var(--holes);
    stroke-width: 1.25;
  }

  .dot {
    fill: var(--accent);
    stroke: var(--accent-edge);
    vector-effect: non-scaling-stroke;
    animation: drop 0.45s cubic-bezier(0.2, 0.8, 0.3, 1) backwards;
  }

  @keyframes drop {
    from {
      opacity: 0;
      transform: translateY(-14px);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .dot {
      animation: none;
    }
  }

  .columns {
    display: flex;
    flex-wrap: wrap;
    gap: 40px 96px;
    padding-right: clamp(40px, 7.3vw, 140px);
  }

  .intro {
    display: flex;
    flex: 1 1 480px;
    flex-direction: column;
    align-items: flex-start;
    gap: 14px;
    max-width: 640px;
  }

  h1 {
    margin: 0;
    font-size: 38px;
    font-weight: normal;
    line-height: 1.15;
    letter-spacing: -0.015em;
  }

  .intro > p {
    max-width: 52ch;
    margin: 0;
    color: var(--secondary);
    font-size: 17px;
    line-height: 1.55;
  }

  .intro > p[role="alert"] {
    color: var(--text);
    font-size: 14px;
    overflow-wrap: anywhere;
  }

  .open {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 12px 20px;
    margin-top: 14px;
    color: var(--dimmed);
    font-size: 14px;
  }

  .primary {
    display: flex;
    align-items: center;
    gap: 10px;
    height: 40px;
    padding: 0 10px 0 16px;
    font-size: 15px;
  }

  kbd {
    margin-left: 4px;
  }

  .recent {
    flex: 1 1 420px;
    max-width: 620px;
    min-width: 0;
  }

  h2 {
    margin: 0 0 8px;
    padding-left: 14px;
    color: var(--secondary);
    font-size: 14px;
    font-weight: normal;
  }

  ul {
    display: flex;
    flex-direction: column;
    gap: 2px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  li > button {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    gap: 2px 24px;
    width: 100%;
    padding: 11px 14px;
    color: var(--text);
    text-align: left;
    overflow-wrap: anywhere;
  }

  .project {
    font-size: 15px;
  }

  .when {
    color: var(--dimmed);
    text-align: right;
  }

  .path {
    color: var(--secondary);
    font: 13px "IBM Plex Mono", monospace;
  }

  .branch {
    text-align: right;
  }

  .missing > button {
    opacity: 0.5;
  }

  li p {
    margin: 0 0 8px;
    padding: 0 14px;
    color: var(--secondary);
  }
</style>
