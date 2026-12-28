<script lang="ts">
  import Icon from "./Icon.svelte";
  import { tick } from "svelte";
  import { clock, places, type Agent, type Ask } from "./agents";
  import Menu from "./Menu.svelte";
  import type { Extra, Program } from "./terminals";

  type Props = {
    agents: Agent[];
    /** Open questions: a subagent with one needs the person. */
    asks: Ask[];
    selected: string;
    /** Claude Code's own name, line and ring. */
    main: { name: string; line: string; ring: "needs" | "working" | "off" };
    /** The terminals "New" opened. */
    extras: Extra[];
    now: number;
    /** 64 px wide: the symbols only. */
    narrow: boolean;
    onpick: (id: string) => void;
    /** The agents found on this computer. */
    installed: () => Promise<Program[]>;
    onnew: (program: Program) => void;
    onclose: (key: number) => void;
    onrename: (key: number, name: string) => void;
    /** "" goes back to the name Claude Code gives itself. */
    onrenamemain: (name: string) => void;
  };
  let { agents, asks, selected, main, extras, now, narrow, onpick, installed, onnew, onclose, onrename, onrenamemain }: Props =
    $props();

  const subagents = $derived(places(agents));
  const rows = $derived([
    { id: "main", name: main.name, time: "", line: main.line, ring: main.ring },
    ...subagents.working.map((agent) => ({
      id: agent.id,
      name: agent.name,
      time: clock(now - agent.started),
      line: agent.task,
      ring: asks.some((ask) => ask.agent === agent.id) ? ("needs" as const) : ("working" as const),
    })),
  ]);
  /** Done, and their report not read yet: apart from who is at work. */
  const reports = $derived(
    subagents.unread.map((agent) => ({
      id: agent.id,
      name: agent.name,
      time: "",
      line: agent.task,
      ring: "needs" as const,
      says: "report to read",
    })),
  );
  const counted = $derived(rows.length + extras.filter((extra) => extra.program !== "shell").length);
  const idOf = (extra: Extra) => `term:${extra.key}`;
  const status = (extra: Extra) => (extra.open ? "Open" : "Closed");

  let menu: Menu;
  const agentNames = { claude: "Claude Code", codex: "Codex", shell: "Terminal" };
  const pointer = (event: MouseEvent | KeyboardEvent) =>
    event instanceof MouseEvent ? { x: event.clientX, y: event.clientY } : undefined;
  /** The keys that ask for a menu. */
  const menuKey = (event: KeyboardEvent) => event.key === "ContextMenu" || (event.key === "F10" && event.shiftKey);

  /** "Terminal" or "Agent", from the button, the right button on the sidebar or its keys. */
  function newMenu(event: MouseEvent | KeyboardEvent) {
    event.preventDefault();
    event.stopPropagation();
    const from = event.currentTarget as Element;
    // Read now: the list of agents is asked for later.
    const at = event.type === "click" ? undefined : pointer(event);
    const agentMenu = async () => {
      const found = await installed();
      const items = found.map((program) => ({ label: agentNames[program], onpick: () => onnew(program) }));
      menu.show(items.length ? items : [{ label: "No agent found on this computer", onpick: () => {} }], from, at);
    };
    menu.show(
      [
        { label: "Terminal", onpick: () => onnew("shell") },
        { label: "Agent ›", onpick: agentMenu },
      ],
      from,
      at,
    );
  }

  /** A row that can be renamed: a terminal of "New", or the main Claude Code, which never closes. */
  function rowMenu(event: MouseEvent | KeyboardEvent, extra?: Extra) {
    event.preventDefault();
    event.stopPropagation();
    pointed = undefined;
    const row = event.currentTarget as HTMLElement;
    const close = extra ? [{ label: "Close", onpick: () => onclose(extra.key) }] : [];
    menu.show([{ label: "Rename", onpick: () => rename(row, extra) }, ...close], row, pointer(event));
  }

  function rowKey(event: KeyboardEvent, extra?: Extra) {
    if (event.key === "F2") rename(event.currentTarget as HTMLElement, extra);
    else if (menuKey(event)) rowMenu(event, extra);
  }

  /** The row being renamed, and where its box goes: over the row, in both widths. */
  let renaming = $state.raw<{ key?: number; name: string; top: number; left: number }>();
  let box = $state<HTMLInputElement>();

  async function rename(row: HTMLElement, extra?: Extra) {
    const { top, left } = row.getBoundingClientRect();
    renaming = { key: extra?.key, name: extra?.name ?? main.name, top, left };
    await tick();
    box?.select();
  }

  function renamed(keep: boolean) {
    if (!renaming) return;
    const { key, name: before } = renaming;
    const name = box!.value;
    renaming = undefined;
    // Left as it was, the main one goes on following its conversation.
    if (!keep || name === before) return;
    if (key === undefined) onrenamemain(name);
    else onrename(key, name);
  }

  /** The reports already read, in the order they were. */
  const holes = $derived(subagents.read);
  /** Six to a line, and thirty to begin with. */
  const empty = $derived(Math.max(30, Math.ceil(holes.length / 6) * 6) - holes.length);

  /** The row or hole under the pointer or the focus, and where it is on screen. */
  let pointed = $state<{ id: string; top: number }>();
  const shown = $derived(holes.find((agent) => agent.id === pointed?.id));
  /** The narrow sidebar has no room for names: they show beside it, one at a time. */
  const tip = $derived.by(() => {
    if (!narrow || !pointed) return;
    const row = [...rows, ...reports].find((row) => row.id === pointed!.id);
    const extra = extras.find((extra) => idOf(extra) === pointed!.id);
    const name = row
      ? `${row.name}: ${row.line}`
      : extra
        ? `${extra.name}: ${status(extra)}`
        : pointed.id === "new"
          ? "New"
          : shown && `${shown.name}: ${shown.task}`;
    return name ? { text: name, top: pointed.top } : undefined;
  });

  function point(event: Event, id: string) {
    const box = (event.currentTarget as HTMLElement).getBoundingClientRect();
    pointed = { id, top: box.top + box.height / 2 };
  }

  const states = { needs: "needs you", working: "working", off: "not running" };
</script>

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
{#snippet agentRow(row: (typeof rows)[number] & { says?: string })}
  <li>
    <button
      class="row"
      aria-current={selected === row.id}
      aria-label="{row.name}, {row.says ?? states[row.ring]}: {row.line}"
      onclick={() => onpick(row.id)}
      ondblclick={(event) => row.id === "main" && rename(event.currentTarget)}
      oncontextmenu={(event) => row.id === "main" && rowMenu(event)}
      onkeydown={(event) => row.id === "main" && rowKey(event)}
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
{/snippet}

<nav class={[narrow && "narrow"]} aria-label="Agents" oncontextmenu={newMenu}>
  <h2 class="text">Agents <span>{counted}</span></h2>
  <ul>
    {#each rows as row (row.id)}
      {@render agentRow(row)}
    {/each}
    {#each extras as extra (extra.key)}
      <li class="extra">
        <button
          class="row"
          aria-current={selected === idOf(extra)}
          aria-label="{extra.name}, {status(extra).toLowerCase()}"
          onclick={() => onpick(idOf(extra))}
          ondblclick={(event) => rename(event.currentTarget, extra)}
          oncontextmenu={(event) => rowMenu(event, extra)}
          onkeydown={(event) => rowKey(event, extra)}
          onpointerenter={(event) => point(event, idOf(extra))}
          onpointerleave={() => (pointed = undefined)}
          onfocus={(event) => point(event, idOf(extra))}
          onblur={() => (pointed = undefined)}
        >
          <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
            <circle class={extra.open ? "open" : "off"} cx="9" cy="9" r="6.5" />
          </svg>
          <span class="text">
            <span class="head"><span class="name">{extra.name}</span></span>
            <span class="line">{status(extra)}</span>
          </span>
        </button>
        <button class="end text" aria-label="Close {extra.name}" title="Close" onclick={() => onclose(extra.key)}><Icon name="close" /></button
        >
      </li>
    {/each}
  </ul>
  <button
    class="new"
    aria-label="New"
    aria-haspopup="menu"
    onclick={newMenu}
    onkeydown={(event) => menuKey(event) && newMenu(event)}
    onpointerenter={(event) => point(event, "new")}
    onpointerleave={() => (pointed = undefined)}
    onfocus={(event) => point(event, "new")}
    onblur={() => (pointed = undefined)}><Icon name="plus" /><span class="text">New</span></button
  >
  <section class="read" aria-labelledby="reports-title">
    <h2 class="text" id="reports-title">Reports <span>{reports.length}</span></h2>
    {#if reports.length}
      <ul>
        {#each reports as row (row.id)}
          {@render agentRow(row)}
        {/each}
      </ul>
    {/if}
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
  </section>
  {#if tip}
    <span class="tip" aria-hidden="true" style:top="{tip.top}px">{tip.text}</span>
  {/if}
  {#if renaming}
    <input
      class="rename"
      aria-label="Terminal name"
      bind:this={box}
      value={renaming.name}
      style:top="{renaming.top}px"
      style:left="{renaming.left}px"
      onkeydown={(event) => {
        if (event.key !== "Enter" && event.key !== "Escape") return;
        event.preventDefault();
        event.stopPropagation();
        renamed(event.key === "Enter");
      }}
      onblur={() => renamed(true)}
    />
  {/if}
</nav>
<Menu bind:this={menu} label="New" />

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
    font-size: 13px;
  }

  /* As tall as what it holds, so that "New" sits under the last name; with many, it scrolls. */
  ul {
    flex: 0 1 auto;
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
    stroke: var(--accent);
    stroke-width: 3.5;
  }

  .arc {
    stroke: var(--accent);
    stroke-width: 2.5;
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

  li.extra {
    position: relative;
  }

  .end {
    position: absolute;
    top: 6px;
    right: 6px;
    display: flex;
    align-items: center;
    justify-content: center;
    width: 28px;
    height: 28px;
    padding: 0;
    border: none;
    background: var(--chosen);
    color: var(--secondary);
    opacity: 0;
  }

  li.extra:hover .end,
  li.extra:focus-within .end {
    opacity: 1;
  }

  circle.open {
    stroke: var(--text);
  }

  .new {
    display: flex;
    flex: none;
    align-items: center;
    gap: 11px;
    margin: 0 8px 12px;
    padding: 6px 17px;
    text-align: left;
  }

  .narrow .new {
    justify-content: center;
    padding: 6px 0;
  }

  .rename {
    position: fixed;
    z-index: 30;
    width: 208px;
    padding: 8px 10px;
    border: 1px solid var(--route);
    border-radius: 6px;
    background: var(--sheet);
    color: var(--text);
    font: inherit;
  }

  /* Its own place, below a line: what is done is never among what runs. */
  .read {
    display: flex;
    flex: none;
    flex-direction: column;
    max-height: 55%;
    margin-top: auto;
    border-top: 1px solid var(--separator);
  }

  ul,
  .mesh {
    scrollbar-width: thin;
  }

  /* With many, the list scrolls and the holes stay in sight. */
  .read ul {
    flex: 0 1 auto;
    padding-bottom: 8px;
  }

  .about {
    flex: none;
    min-height: 54px;
    padding: 4px 14px 0 18px;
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
    min-height: 56px;
    padding: 3px 2px 16px 18px;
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

  /* 20 px to click, around a hole of 16. */
  .hole::after {
    content: "";
    position: absolute;
    inset: -3.5px;
  }

  .hole {
    position: relative;
    padding: 0;
    border-color: var(--secondary);
    background: var(--secondary);
  }

  .hole:hover,
  .hole[aria-current="true"] {
    border-color: var(--text);
    background: var(--text);
  }

  .hole[aria-current="true"] {
    box-shadow:
      0 0 0 2px var(--background),
      0 0 0 3.5px var(--text);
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
    padding-top: 6px;
  }

  .narrow .mesh {
    grid-template-columns: repeat(2, 20px);
    gap: 8px;
    padding-left: 8px;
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
