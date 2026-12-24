<script lang="ts">
  import { invoke } from "@tauri-apps/api/core";
  import { open } from "@tauri-apps/plugin-dialog";
  import { sortByPath, type ChangedFile } from "./files";
  import FileView from "./FileView.svelte";
  import { orderByMap, readPlan } from "./plan";
  import PlanView from "./PlanView.svelte";

  type Repository = {
    root: string;
    branch: string;
    main: string;
    files: ChangedFile[];
    plan: string | null;
    plan_unreadable: boolean;
  };

  // `raw`: file contents are only read, never changed.
  let repository = $state.raw<Repository>();
  let selected = $state.raw<ChangedFile | "plan">();
  let view = $state<FileView | PlanView>();
  let error = $state("");
  let busy = $state(false);
  const name = $derived(repository?.root.split("/").filter(Boolean).at(-1));
  const read = $derived(
    repository &&
      (repository.plan_unreadable
        ? { problem: ".crivo/revisao.md could not be read." }
        : readPlan(repository.plan, repository.branch)),
  );
  const plan = $derived(read && "sections" in read ? read : undefined);
  const listed = $derived(orderByMap(repository?.files ?? [], plan?.entries ?? []));
  const route = $derived(Boolean(plan?.entries.length));
  const mapped = $derived(listed.filter((item) => item.reason !== null));
  const off = $derived(listed.filter((item) => item.reason === null));
  const reason = $derived(listed.find((item) => item.file === selected)?.reason);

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
      selected = plan ? "plan" : listed[0]?.file;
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
    } else if (event.key.toLowerCase() === "p" && !event.ctrlKey && !event.altKey && plan) {
      event.preventDefault();
      selected = "plan";
    }
  }
</script>

<svelte:window onkeydown={keys} />

{#snippet item(file: ChangedFile, why: string | null)}
  {const slash = $derived(file.path.lastIndexOf("/") + 1)}
  <li>
    <button aria-current={file === selected} onclick={() => (selected = file)}>
      <span class="folder">{file.path.slice(0, slash)}</span>{file.path.slice(slash)}
      {#if file.status !== "changed"}<span class="status">{file.status}</span>{/if}
      {#if why}<span class="reason">{why}</span>{/if}
    </button>
  </li>
{/snippet}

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
      {#if plan}
        <button
          class="plan"
          aria-current={selected === "plan"}
          aria-keyshortcuts="p"
          onclick={() => (selected = "plan")}>Plan <kbd>P</kbd></button
        >
      {/if}
      <h2 id="files-title">{route ? "Diff map" : "Files"}</h2>
      {#if read && "problem" in read}
        <p class="note">No plan. {read.problem}</p>
      {:else if !route}
        <p class="note">The diff map has not been written yet.</p>
      {/if}
      {#if repository.files.length === 0}
        <p>Nothing has changed since this branch left the main branch.</p>
      {:else if route}
        <ul class="route">
          {#each mapped as { file, reason } (file.path)}
            {@render item(file, reason)}
          {/each}
        </ul>
        {#if off.length}
          <p class="note">Off the map: the agent gave no reason for these</p>
          <ul>
            {#each off as { file } (file.path)}
              {@render item(file, null)}
            {/each}
          </ul>
        {/if}
      {:else}
        <ul>
          {#each off as { file } (file.path)}
            {@render item(file, null)}
          {/each}
        </ul>
      {/if}
    </nav>
    {#if selected === "plan" && plan}
      <PlanView bind:this={view} sections={plan.sections} />
    {:else if selected && selected !== "plan"}
      {#key selected}
        <FileView bind:this={view} file={selected} {reason} />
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

  .plan {
    display: block;
    width: 100%;
    margin-bottom: 8px;
    padding: 4px 12px;
    border: none;
    background: none;
    color: inherit;
    font-size: 14.5px;
    line-height: 24px;
    text-align: left;
  }

  kbd {
    margin-left: 8px;
    color: var(--dimmed);
    font: 12px "IBM Plex Mono", monospace;
  }

  .note {
    color: var(--secondary);
  }

  .reason {
    display: block;
    color: var(--reason);
    font: 15.5px/1.45 "Source Serif 4", serif;
  }

  /* The route: one line down the files of the map, in the order to read them. */
  .route li {
    position: relative;
  }

  .route li::before {
    content: "";
    position: absolute;
    top: 0;
    bottom: 0;
    left: 17px;
    width: 2px;
    background: var(--route);
  }

  .route li button {
    padding-left: 34px;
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

  li button[aria-current="true"],
  .plan[aria-current="true"] {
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
