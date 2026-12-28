<script lang="ts">
  import { renderMarkdown } from "./markdown";

  let { text }: { text: string } = $props();
</script>

<!-- Safe as HTML: nothing written in the file goes through as a tag (markdown.ts). -->
<div class="markdown">{@html renderMarkdown(text)}</div>

<style>
  /* As a README on GitHub. */
  .markdown {
    max-width: var(--text-width, 1000px);
    margin-inline: auto;
    font: calc(16px * var(--text-zoom, 1)) / 1.5 var(--text-font, sans-serif);
    overflow-wrap: anywhere;
  }

  .markdown :global(:is(h1, h2, h3, h4, h5, h6)) {
    margin: 24px 0 16px;
    font-weight: 600;
    line-height: 1.25;
  }

  .markdown :global(h1) {
    font-size: 2em;
  }

  .markdown :global(h2) {
    font-size: 1.5em;
  }

  .markdown :global(:is(h1, h2)) {
    padding-bottom: 0.3em;
    border-bottom: 1px solid var(--separator);
  }

  .markdown :global(h3) {
    font-size: 1.25em;
  }

  .markdown :global(h4) {
    font-size: 1em;
  }

  .markdown :global(h5) {
    font-size: 0.875em;
  }

  .markdown :global(h6) {
    color: var(--secondary);
    font-size: 0.85em;
  }

  .markdown > :global(:first-child) {
    margin-top: 0;
  }

  .markdown :global(:is(p, ul, ol, table, pre, blockquote)) {
    margin: 0 0 16px;
  }

  .markdown > :global(:last-child) {
    margin-bottom: 0;
  }

  .markdown :global(:is(ul, ol)) {
    padding-left: 2em;
  }

  .markdown :global(:is(li > ul, li > ol)) {
    margin-bottom: 0;
  }

  .markdown :global(li + li) {
    margin-top: 0.25em;
  }

  .markdown :global(li.task) {
    list-style: none;
  }

  .markdown :global(:is(code, pre)) {
    border-radius: 6px;
    background: rgb(129 139 152 / 0.2);
    font: calc(var(--code-size, 14px) * var(--text-zoom, 1)) / 1.45 ui-monospace, SFMono-Regular, Consolas, monospace;
  }

  .markdown :global(code) {
    padding: 0.2em 0.4em;
  }

  .markdown :global(pre) {
    overflow-x: auto;
    padding: 16px;
    background: rgb(129 139 152 / 0.12);
    tab-size: var(--tab-width, 4);
  }

  .markdown :global(pre code) {
    padding: 0;
    background: none;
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
    padding: 6px 13px;
    border: 1px solid var(--separator);
  }

  .markdown :global(th) {
    font-weight: 600;
  }

  .markdown :global(tbody tr:nth-child(even)) {
    background: rgb(129 139 152 / 0.1);
  }

  .markdown :global(blockquote) {
    padding: 0 1em;
    border-left: 0.25em solid var(--separator);
    color: var(--secondary);
  }

  .markdown :global(hr) {
    height: 0.25em;
    margin: 24px 0;
    border: none;
    background: var(--separator);
  }

  /* Not clickable: the address shows on hover. */
  .markdown :global(.link) {
    color: var(--keyword);
    text-decoration: underline;
  }
</style>
