<script lang="ts">
  let { sections }: { sections: { title: string; body: string }[] } = $props();
  let content: HTMLElement;

  export function selectAll() {
    getSelection()!.selectAllChildren(content);
  }

  export function focus() {
    content.focus();
  }
</script>

<section aria-label="Plan">
  <header><h2>Plan</h2></header>
  <div bind:this={content} tabindex="-1">
    {#each sections as { title, body }}
      <h3>{title}</h3>
      <!-- The Agent's Markdown, as written. -->
      <p>{body}</p>
    {/each}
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
    padding: 8px 12px;
    border-bottom: 1px solid var(--separator);
  }

  h2 {
    margin: 0;
    font-size: 14.5px;
    font-weight: normal;
    line-height: 24px;
  }

  div {
    overflow-y: auto;
    padding: 0 24px 24px;
    font: 17px/1.6 "Source Serif 4", serif;
    overflow-wrap: anywhere;
  }

  h3 {
    margin: 20px 0 4px;
    color: var(--secondary);
    font: 13px "IBM Plex Sans", sans-serif;
  }

  p {
    max-width: 75ch;
    margin: 0;
    white-space: pre-wrap;
  }
</style>
