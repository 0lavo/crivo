<script lang="ts">
  import { renderMarkdown } from "./markdown";

  let { text }: { text: string } = $props();
</script>

<!-- Safe as HTML: nothing written in the file goes through as a tag (markdown.ts). -->
<div class="markdown">{@html renderMarkdown(text)}</div>

<style>
  .markdown {
    max-width: 80ch;
    font: 17px/1.6 "Source Serif 4", serif;
    overflow-wrap: anywhere;
  }

  .markdown :global(:is(h1, h2, h3, h4, h5, h6)) {
    margin: 1.4em 0 0.5em;
    font-family: "IBM Plex Sans", sans-serif;
    font-weight: normal;
    line-height: 1.3;
  }

  .markdown :global(h1) {
    font-size: 26px;
  }

  .markdown :global(h2) {
    padding-bottom: 4px;
    border-bottom: 1px solid var(--separator);
    font-size: 21px;
  }

  .markdown :global(h3) {
    font-size: 18px;
  }

  .markdown :global(:is(h4, h5, h6)) {
    color: var(--secondary);
    font-size: 15px;
  }

  .markdown > :global(:first-child) {
    margin-top: 0;
  }

  .markdown :global(:is(p, ul, ol, table, pre, blockquote)) {
    margin: 0 0 0.8em;
  }

  .markdown :global(:is(ul, ol)) {
    padding-left: 1.6em;
  }

  .markdown :global(:is(li > ul, li > ol)) {
    margin-bottom: 0;
  }

  .markdown :global(:is(code, pre)) {
    border-radius: 6px;
    background: var(--background);
    font: var(--code-size, 14px) / 1.6 "IBM Plex Mono", monospace;
  }

  .markdown :global(code) {
    padding: 1px 4px;
  }

  .markdown :global(pre) {
    overflow-x: auto;
    padding: 10px 14px;
    tab-size: var(--tab-width, 4);
  }

  .markdown :global(pre code) {
    padding: 0;
    overflow-wrap: normal;
  }

  /* A wide table scrolls by itself, and its words are not cut letter by letter. */
  .markdown :global(table) {
    display: block;
    overflow-x: auto;
    border-collapse: collapse;
    overflow-wrap: normal;
  }

  .markdown :global(:is(th, td)) {
    padding: 4px 10px;
    border: 1px solid var(--separator);
  }

  .markdown :global(th) {
    background: var(--background);
    font-weight: normal;
    font-family: "IBM Plex Sans", sans-serif;
  }

  .markdown :global(blockquote) {
    padding-left: 14px;
    border-left: 3px solid var(--separator);
    color: var(--secondary);
  }

  .markdown :global(hr) {
    border: none;
    border-top: 1px solid var(--separator);
  }

  /* Not clickable: the address shows on hover. */
  .markdown :global(.link) {
    color: var(--keyword);
    text-decoration: underline;
  }
</style>
