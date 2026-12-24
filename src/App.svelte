<script lang="ts">
  import { invoke } from "@tauri-apps/api/core";
  import { open } from "@tauri-apps/plugin-dialog";
  import { sortByPath, type ChangedFile } from "./files";
  import FileView from "./FileView.svelte";

  type Repository = { root: string; branch: string; main: string; files: ChangedFile[] };

  // `raw`: file contents are only read, never changed.
  let repository = $state.raw<Repository>();
  let selected = $state.raw<ChangedFile>();
  let view = $state<FileView>();
  let error = $state("");
  let busy = $state(false);
  const name = $derived(repository?.root.split("/").filter(Boolean).at(-1));

  async function openFolder() {
    busy = true;
    try {
      const folder = await open({ directory: true });
      if (folder === null) return;
      repository = undefined;
      selected = undefined;
      error = "";
      const opened = await invoke<Repository>("open_repository", { folder });
      repository = { ...opened, files: sortByPath(opened.files) };
      selected = repository.files[0];
    } catch (reason) {
      error = String(reason);
    } finally {
      busy = false;
    }
  }

  function keys(event: KeyboardEvent) {
    if (event.ctrlKey && !event.altKey && !event.shiftKey && event.key.toLowerCase() === "a") {
      // Left alone, the page would select the whole app.
      event.preventDefault();
      view?.selectAll();
    }
  }
</script>

<svelte:window onkeydown={keys} />

<main>
  <header>
    <button onclick={openFolder} disabled={busy}>Open folder</button>
    {#if repository}
      <span class="name">{name}</span>
      <h1>{repository.branch}</h1>
      <span>compared with {repository.main}</span>
      <span class="root">{repository.root}</span>
    {/if}
  </header>
  {#if repository}
    <nav aria-labelledby="files-title">
      <h2 id="files-title">Files</h2>
      {#if repository.files.length === 0}
        <p>Nothing has changed since this branch left the main branch.</p>
      {:else}
        <ul>
          {#each repository.files as file (file.path)}
            {const name = $derived(file.path.lastIndexOf("/") + 1)}
            <li>
              <button aria-current={file === selected} onclick={() => (selected = file)}>
                <span class="folder">{file.path.slice(0, name)}</span>{file.path.slice(name)}
                {#if file.status !== "changed"}<span class="status">{file.status}</span>{/if}
              </button>
            </li>
          {/each}
        </ul>
      {/if}
    </nav>
    {#if selected}
      {#key selected}
        <FileView bind:this={view} file={selected} />
      {/key}
    {/if}
  {:else if error}
    <p role="alert">{error}</p>
  {/if}
</main>

<style>
  main {
    display: grid;
    grid-template: auto minmax(0, 1fr) / clamp(280px, 28%, 540px) 1fr;
    height: 100vh;
  }

  header {
    grid-column: 1 / -1;
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 4px 12px;
    padding: 8px 12px;
    border-bottom: 1px solid var(--separator);
  }

  h1,
  h2 {
    margin: 0;
    font-size: 14px;
    font-weight: normal;
  }

  h1 {
    padding: 0 8px;
    background: var(--open-file);
    font-size: 17px;
  }

  .name {
    font-size: 14px;
  }

  .root {
    margin-left: auto;
    color: var(--dimmed);
    font-size: 12px;
  }

  h1,
  .name,
  .root,
  li button {
    font-family: "IBM Plex Mono", monospace;
    overflow-wrap: anywhere;
  }

  .folder,
  .status {
    color: var(--secondary);
  }

  nav {
    overflow-y: auto;
    padding: 8px 0;
    border-right: 1px solid var(--separator);
  }

  h2,
  nav p {
    padding: 0 12px;
  }

  ul {
    margin: 8px 0;
    padding: 0;
    list-style: none;
  }

  li button {
    display: block;
    width: 100%;
    padding: 4px 12px;
    border: none;
    background: none;
    color: inherit;
    font-size: 14.5px;
    line-height: 24px;
    text-align: left;
  }

  li button[aria-current="true"] {
    background: var(--open-file);
  }

  .status {
    margin-left: 8px;
    font: 13px "IBM Plex Sans", sans-serif;
  }

  p[role="alert"] {
    grid-column: 1 / -1;
    padding: 0 12px;
  }
</style>
