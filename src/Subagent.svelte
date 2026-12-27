<script lang="ts">
  import { clock, type Agent } from "./agents";

  type Props = {
    agent: Agent;
    /** The open folder, left out of the paths inside it. */
    folder: string;
    now: number;
  };
  let { agent, folder, now }: Props = $props();

  const working = $derived(agent.ended === undefined);
  const took = $derived(clock((agent.ended ?? now) - agent.started));
  const inside = $derived(`${folder.replaceAll("\\", "/").replace(/\/$/, "")}/`.toLowerCase());

  function shorten(detail: string) {
    const plain = detail.replaceAll("\\", "/");
    return plain.toLowerCase().startsWith(inside) ? plain.slice(inside.length) : detail;
  }
</script>

<section aria-label={agent.name}>
  <header>
    <h2>{agent.name}</h2>
    <span>{working ? `Working, ${took}` : `Finished in ${took}`}</span>
  </header>
  <div class="body">
    <p class="task">{agent.task}</p>
    {#if agent.report}
      <h3>Report</h3>
      <!-- Text of an agent is only ever text. -->
      <div class="report">{agent.report}</div>
    {:else if !working}
      <p class="none">It handed over no report.</p>
    {/if}
    <h3>{working ? "What it is doing" : "What it did"}</h3>
    <ol>
      {#each agent.steps.toReversed() as step (step)}
        <li>
          <span class="at">{clock(step.at - agent.started)}</span>
          <span class="what">
            <span>{step.title}</span>
            <code>{shorten(step.detail)}</code>
          </span>
          <span class="result">{step.running ? "Running" : step.failed ? "Failed" : ""}</span>
        </li>
      {/each}
    </ol>
  </div>
  <p class="only">Read only. To change what it does, ask Claude Code.</p>
</section>

<style>
  section {
    display: flex;
    flex-direction: column;
    height: 100%;
    min-width: 0;
    min-height: 0;
  }

  header {
    display: flex;
    justify-content: space-between;
    gap: 16px;
    padding: 10px 12px 6px 24px;
    white-space: nowrap;
  }

  h2,
  h3 {
    margin: 0;
    font-size: 14px;
    font-weight: normal;
  }

  h2 {
    overflow: hidden;
    text-overflow: ellipsis;
  }

  header span,
  h3,
  .none,
  .only {
    color: var(--secondary);
  }

  header span {
    font-size: 13px;
  }

  .body {
    flex: 1;
    min-height: 0;
    padding: 14px 24px;
    overflow: auto;
    overflow-wrap: anywhere;
  }

  .task {
    margin: 0 0 20px;
    font-size: 16px;
  }

  h3 {
    margin-bottom: 6px;
  }

  .report {
    margin-bottom: 28px;
    padding: 12px 0;
    border-top: 1px solid var(--separator);
    white-space: pre-wrap;
  }

  ol {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  li {
    display: grid;
    grid-template-columns: 44px minmax(0, 1fr) auto;
    gap: 0 8px;
    padding: 9px 0 10px;
    border-top: 1px solid var(--separator);
  }

  .what > * {
    display: block;
  }

  .at,
  code {
    color: var(--dimmed);
    font: 13px/20px "IBM Plex Mono", monospace;
    font-variant-ligatures: none;
  }

  .result {
    font-size: 13px;
  }

  .only {
    margin: 0;
    padding: 13px 24px;
    border-top: 1px solid var(--separator);
    font-size: 13.5px;
  }
</style>
