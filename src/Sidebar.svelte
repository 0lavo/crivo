<script lang="ts">
  import { clock, type Agent, type Ask } from "./agents";

  type Props = {
    agents: Agent[];
    /** Open questions: a subagent with one needs the person. */
    asks: Ask[];
    selected: string;
    /** Claude Code's own line, and its ring. */
    main: { line: string; ring: "needs" | "working" | "off" };
    now: number;
    /** 64 px wide: the symbols only. */
    narrow: boolean;
    onpick: (id: string) => void;
  };
  let { agents, asks, selected, main, now, narrow, onpick }: Props = $props();

  const rows = $derived([
    { id: "main", name: "Claude Code", time: "", line: main.line, ring: main.ring },
    ...agents
      .filter((agent) => agent.read === undefined)
      .map((agent) => ({
        id: agent.id,
        name: agent.name,
        time: agent.ended === undefined ? clock(now - agent.started) : "Report",
        line: agent.task,
        ring:
          agent.ended === undefined && !asks.some((ask) => ask.agent === agent.id)
            ? ("working" as const)
            : ("needs" as const),
      })),
  ]);
  /** The reports already read, in the order they were. */
  const holes = $derived(agents.filter((agent) => agent.read !== undefined).sort((a, b) => a.read! - b.read!));
  /** Six to a line, and thirty to begin with. */
  const empty = $derived(Math.max(30, Math.ceil(holes.length / 6) * 6) - holes.length);

  /** The row or hole under the pointer or the focus, and where it is on screen. */
  let pointed = $state<{ id: string; top: number }>();
  const shown = $derived(holes.find((agent) => agent.id === pointed?.id));
  /** The narrow sidebar has no room for names: they show beside it, one at a time. */
  const tip = $derived.by(() => {
    if (!narrow || !pointed) return;
    const row = rows.find((row) => row.id === pointed!.id);
    const name = row ? `${row.name}: ${row.line}` : shown && `${shown.name}: ${shown.task}`;
    return name ? { text: name, top: pointed.top } : undefined;
  });

  function point(event: Event, id: string) {
    const box = (event.currentTarget as HTMLElement).getBoundingClientRect();
    pointed = { id, top: box.top + box.height / 2 };
  }

  const states = { needs: "needs you", working: "working", off: "not running" };
</script>

<nav class={[narrow && "narrow"]} aria-label="Agents">
  <h2 class="text">Agents <span>{agents.length + 1}</span></h2>
  <ul>
    {#each rows as row (row.id)}
      <li>
        <button
          class="row"
          aria-current={selected === row.id}
          aria-label="{row.name}, {states[row.ring]}: {row.line}"
          onclick={() => onpick(row.id)}
          onpointerenter={(event) => point(event, row.id)}
          onpointerleave={() => (pointed = undefined)}
          onfocus={(event) => point(event, row.id)}
          onblur={() => (pointed = undefined)}
        >
          <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
            <circle class={row.ring} cx="9" cy="9" r="6.5" />
            {#if row.ring === "working"}
              <path class="arc" d="M9 2.5A6.5 6.5 0 0 1 15.5 9" />
            {/if}
          </svg>
          <span class="text">
            <span class="head"><span class="name">{row.name}</span><span class="time">{row.time}</span></span>
            <span class={["line", row.ring === "needs" && "needs"]}>{row.line}</span>
          </span>
        </button>
      </li>
    {/each}
  </ul>
  <div class="read">
    <div class="text about" aria-live="polite">
      <span class="head">
        <span class="name">{shown ? shown.name : holes.length ? "Read" : "Agents drop in here"}</span>
        <span class="time">{holes.length}</span>
      </span>
      <span class="line">
        {shown ? shown.task : holes.length ? "Point at a hole to see who it was" : "once you have read their report"}
      </span>
    </div>
    <div class="mesh">
      {#each holes as agent (agent.id)}
        <button
          class="hole"
          aria-current={selected === agent.id}
          aria-label="{agent.name}: {agent.task}"
          onclick={() => onpick(agent.id)}
          onpointerenter={(event) => point(event, agent.id)}
          onpointerleave={() => (pointed = undefined)}
          onfocus={(event) => point(event, agent.id)}
          onblur={() => (pointed = undefined)}
        ></button>
      {/each}
      <!-- Only while they fit: the narrow sidebar is not filled with empty ones. -->
      {#each { length: narrow ? Math.max(0, 12 - holes.length) : empty }}
        <i aria-hidden="true"></i>
      {/each}
    </div>
  </div>
  {#if tip}
    <span class="tip" aria-hidden="true" style:top="{tip.top}px">{tip.text}</span>
  {/if}
</nav>

<style>
  nav {
    display: flex;
    flex: none;
    flex-direction: column;
    width: 224px;
    min-height: 0;
    border-top: 1px solid var(--separator);
    border-right: 1px solid var(--separator);
    user-select: none;
  }

  h2,
  .head {
    display: flex;
    justify-content: space-between;
    gap: 8px;
  }

  h2 {
    margin: 0;
    padding: 12px 18px 8px;
    font-size: 14px;
    font-weight: normal;
  }

  h2 span,
  .time {
    flex: none;
    color: var(--dimmed);
    font-size: 12.5px;
  }

  ul {
    flex: 1;
    min-height: 0;
    margin: 0;
    padding: 4px 8px 12px;
    overflow: hidden auto;
    list-style: none;
  }

  .row {
    display: flex;
    gap: 11px;
    width: 100%;
    min-height: 40px;
    padding: 8px 10px 9px 13px;
    border: none;
    border-radius: 6px;
    background: none;
    color: inherit;
    text-align: left;
  }

  .row:hover,
  .row[aria-current="true"] {
    background: var(--chosen);
  }

  svg {
    flex: none;
    margin-top: 1px;
    fill: none;
  }

  circle {
    stroke: var(--route);
    stroke-width: 2;
  }

  circle.needs {
    stroke: var(--needs-me);
    stroke-width: 3;
  }

  .arc {
    stroke: var(--text);
    stroke-width: 2;
    stroke-linecap: round;
    transform-origin: center;
  }

  .row > .text {
    flex: 1;
    min-width: 0;
  }

  .name,
  .row .line {
    display: block;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .name {
    white-space: nowrap;
  }

  .line {
    display: block;
    color: var(--secondary);
    font-size: 13px;
    line-height: 18px;
  }

  .row .line.needs {
    color: var(--text);
  }

  .read {
    display: flex;
    flex: none;
    flex-direction: column;
    max-height: 45%;
    padding: 14px 0 0 18px;
    border-top: 1px solid var(--separator);
  }

  .about {
    min-height: 54px;
    padding-right: 14px;
    font-size: 13px;
    line-height: 18px;
  }

  .about .name {
    min-width: 0;
  }

  .mesh {
    display: grid;
    grid-template-columns: repeat(6, 20px);
    gap: 12px 13px;
    min-height: 0;
    padding: 3px 2px 16px;
    /* Only the holes scroll: who is pointed at stays in sight. */
    overflow: hidden auto;
  }

  .mesh > * {
    justify-self: center;
    width: 16px;
    height: 16px;
    border: 1.5px solid var(--holes);
    border-radius: 50%;
  }

  .hole {
    padding: 0;
    border-color: var(--secondary);
    background: var(--secondary);
  }

  .hole:hover,
  .hole[aria-current="true"] {
    border-color: var(--needs-me);
    background: var(--needs-me);
  }

  .hole[aria-current="true"] {
    box-shadow:
      0 0 0 2px var(--background),
      0 0 0 3.5px var(--needs-me);
  }

  nav.narrow {
    width: 64px;
  }

  .tip {
    position: fixed;
    z-index: 20;
    left: 68px;
    width: max-content;
    max-width: 320px;
    padding: 4px 8px;
    border: 1px solid var(--separator);
    border-radius: 5px;
    background: var(--open-file);
    font-size: 13px;
    line-height: 18px;
    overflow-wrap: anywhere;
    pointer-events: none;
    transform: translateY(-50%);
  }

  .narrow .text {
    display: none;
  }

  .narrow ul {
    padding-top: 8px;
  }

  .narrow .read {
    padding-left: 8px;
  }

  .narrow .mesh {
    grid-template-columns: repeat(2, 20px);
    gap: 8px;
    scrollbar-width: none;
  }

  @media (prefers-reduced-motion: no-preference) {
    .arc {
      animation: turn 2.4s linear infinite;
    }

    .hole {
      animation: fall 0.5s cubic-bezier(0.3, 0, 0.4, 1) backwards;
    }
  }

  @keyframes turn {
    to {
      transform: rotate(360deg);
    }
  }

  @keyframes fall {
    from {
      opacity: 0;
      transform: translateY(-90px);
    }
  }
</style>
