<script lang="ts">
  import Icon from "./Icon.svelte";
  import Markdown from "./Markdown.svelte";
  import Look from "./Look.svelte";
  import Quote from "./Quote.svelte";
  import type { Draft } from "./comment";

  type Props = {
    sections: { title: string; body: string }[];
    to: string;
    blocked?: string;
    drafts: Map<string, Draft>;
    oncomment: (text: string) => boolean;
    onwrite: () => void;
  };
  let { sections, ...comments }: Props = $props();
  let content = $state<HTMLElement>();
  let quote = $state<Quote>();
  let formatted = $state(true);
  const written = $derived(sections.map(({ title, body }) => `## ${title}\n\n${body}`).join("\n\n"));

  export function comment() {
    return quote?.comment() ?? false;
  }

  export function closeComment() {
    return quote?.close() ?? false;
  }

  export function selectAll() {
    getSelection()!.selectAllChildren(content!);
  }

  export function focus() {
    content?.focus();
  }
</script>

<section aria-label="Plan">
  <header>
    <h2>Plan</h2>
    {#if formatted}<Look />{/if}
    <button class="toggle" aria-pressed={formatted} onclick={() => (formatted = !formatted)}
      ><Icon name="file" />Preview</button
    >
  </header>
  {#if content}
    <Quote bind:this={quote} page={content} source="the plan" name="quote:plan" {...comments} />
  {/if}
  <div class="body reading" bind:this={content} tabindex="-1">
    <div class="column">
      {#if formatted}
        {#each sections as { title, body }}
          <h3>{title}</h3>
          <Markdown text={body} />
        {/each}
      {:else}
        <pre class="raw">{written}</pre>
      {/if}
    </div>
  </div>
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
    gap: 8px;
    padding: 8px 12px;
    border-bottom: 1px solid var(--separator);
  }

  h2 {
    margin: 0 auto 0 0;
    font-size: 14px;
    font-weight: normal;
    line-height: 24px;
  }

  .body {
    overflow-y: auto;
    padding: 0 24px 24px;
    overflow-wrap: anywhere;
  }

  /* The titles keep to the left edge of the text. */
  .column {
    max-width: var(--text-width, 1000px);
    margin-inline: auto;
  }

  h3 {
    margin: 20px 0 4px;
    color: var(--secondary);
    font: 13px "IBM Plex Sans", sans-serif;
  }
</style>
