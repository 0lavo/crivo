<script lang="ts">
  import { invoke } from "@tauri-apps/api/core";
  import { open } from "@tauri-apps/plugin-dialog";
  import { sortByPath, type ChangedFile } from "./files";

  type Repository = { root: string; branch: string; files: ChangedFile[] };

  let repository = $state<Repository>();
  let error = $state("");
  let busy = $state(false);

  async function openFolder() {
    busy = true;
    try {
      const folder = await open({ directory: true });
      if (folder === null) return;
      repository = undefined;
      error = "";
      const opened = await invoke<Repository>("open_repository", { folder });
      repository = { ...opened, files: sortByPath(opened.files) };
    } catch (reason) {
      error = String(reason);
    } finally {
      busy = false;
    }
  }
</script>

<main>
  <header>
    <button onclick={openFolder} disabled={busy}>Open folder</button>
    {#if repository}
      <h1>{repository.branch}</h1>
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
              <span class="folder">{file.path.slice(0, name)}</span>{file.path.slice(name)}
              {#if file.status !== "changed"}<span class="status">{file.status}</span>{/if}
            </li>
          {/each}
        </ul>
      {/if}
    </nav>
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

  h1,
  .root,
  li {
    font-family: "IBM Plex Mono", monospace;
    overflow-wrap: anywhere;
  }

  .root,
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
  nav p,
  li {
    padding: 0 12px;
  }

  ul {
    margin: 8px 0;
    padding: 0;
    list-style: none;
  }

  li {
    padding-block: 4px;
    font-size: 14.5px;
    line-height: 24px;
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
