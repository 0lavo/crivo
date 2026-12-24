<script lang="ts">
  import { invoke } from "@tauri-apps/api/core";

  export type Hit = { path: string; line: number; text: string };
  type Props = {
    folder: string;
    hidden: boolean;
    onopen: (hit: Hit, query: string) => void;
    onclose: () => void;
  };
  let { folder, hidden, onopen, onclose }: Props = $props();

  let query = $state("");
  /** What the results on screen are of: the box may have changed since. */
  let searched = "";
  let result = $state.raw<{ hits: Hit[]; more: boolean }>();
  let busy = $state(false);
  let error = $state("");
  let input: HTMLInputElement;

  /** The hits of each file together; Git already gives them that way. */
  const files = $derived.by(() => {
    const files: { path: string; hits: Hit[] }[] = [];
    for (const hit of result?.hits ?? []) {
      if (files.at(-1)?.path !== hit.path) files.push({ path: hit.path, hits: [] });
      files.at(-1)!.hits.push(hit);
    }
    return files;
  });
  const summary = $derived.by(() => {
    if (busy) return "Searching…";
    if (error) return error;
    if (!result) return "Press Enter to search.";
    if (result.more) return `More than ${result.hits.length} results: only the first ${result.hits.length} are shown.`;
    return result.hits.length === 1 ? "1 result" : `${result.hits.length} results`;
  });

  export function focus() {
    input.select();
  }

  async function run(event: SubmitEvent) {
    event.preventDefault();
    // One search at a time.
    if (busy || !query) return;
    busy = true;
    error = "";
    const text = query;
    try {
      result = await invoke("search", { folder, text });
      searched = text;
    } catch (reason) {
      result = undefined;
      error = String(reason);
    } finally {
      busy = false;
    }
  }
</script>

<aside aria-label="Search the repository" {hidden}>
  <form role="search" onsubmit={run}>
    <input bind:this={input} bind:value={query} aria-label="Text to search for" placeholder="Search the repository" />
    <button type="button" onclick={onclose}>Close</button>
  </form>
  <p role="status">{summary}</p>
  <ul>
    {#each files as { path, hits } (path)}
      <li>
        <span class="path">{path}</span>
        <ul>
          {#each hits as hit (hit.line)}
            <li>
              <button onclick={() => onopen(hit, searched)}><span class="line">{hit.line}</span>{hit.text}</button>
            </li>
          {/each}
        </ul>
      </li>
    {/each}
  </ul>
</aside>

<style>
  aside {
    overflow: auto;
    padding: 8px 0;
    border-right: 1px solid var(--separator);
  }

  form {
    display: flex;
    gap: 8px;
    padding: 0 12px;
  }

  input {
    flex: 1;
    min-width: 0;
    padding: 4px 8px;
    border: 1px solid var(--separator);
    background: var(--background);
    color: inherit;
    font: 14.5px "IBM Plex Mono", monospace;
  }

  p {
    padding: 0 12px;
    color: var(--secondary);
  }

  ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .path {
    display: block;
    padding: 8px 12px 2px;
    font: 14.5px/24px "IBM Plex Mono", monospace;
    overflow-wrap: anywhere;
  }

  li button {
    display: block;
    width: 100%;
    overflow: hidden;
    padding: 0 12px;
    border: none;
    background: none;
    color: var(--secondary);
    font: 13px/22px "IBM Plex Mono", monospace;
    text-align: left;
    text-overflow: ellipsis;
    white-space: pre;
  }

  .line {
    display: inline-block;
    min-width: 5ch;
    margin-right: 8px;
    color: var(--dimmed);
    text-align: right;
  }
</style>
