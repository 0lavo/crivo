<script lang="ts">
  import { invoke } from "@tauri-apps/api/core";
  import { getCurrentWebview } from "@tauri-apps/api/webview";
  import { getCurrentWindow } from "@tauri-apps/api/window";
  import { open } from "@tauri-apps/plugin-dialog";
  import { onMount, tick } from "svelte";
  import { blockKeys } from "./blocks";
  import { readDiff } from "./diff";
  import { sortByPath, type ChangedFile } from "./files";
  import FileView, { type Kept } from "./FileView.svelte";
  import { neighbour, nextPending, shortcut, type Action } from "./keys";
  import { migrateMarks, reviewedBlocks, reviewState, saveBlockMark, saveMark, type Marks } from "./marks";
  import { orderByMap, readPlan } from "./plan";
  import PlanView from "./PlanView.svelte";
  import { forget, loadRecent, remember } from "./recent";
  import Search, { type Hit } from "./Search.svelte";
  import Start from "./Start.svelte";
  import TitleBar from "./TitleBar.svelte";
  import { watch } from "./watch";

  type Repository = {
    root: string;
    branch: string;
    main: string;
    files: ChangedFile[];
    plan: string | null;
    plan_unreadable: boolean;
    state: string;
  };

  // `raw`: file contents are only read, never changed.
  let repository = $state.raw<Repository>();
  let selected = $state.raw<ChangedFile | "plan">();
  let view = $state<FileView | PlanView>();
  let marks = $state.raw<Marks>({});
  let error = $state("");
  let busy = $state(false);
  /** The repository is no longer what is on screen. */
  let stale = $state(false);
  /** Why the last refresh failed. */
  let failed = $state("");
  /** The file that was open, when a refresh found it with no changes. */
  let gone = $state("");
  let kept = $state.raw<Kept>();
  let stopWatching: (() => void) | undefined;
  let help: HTMLElement;
  let searching = $state(false);
  let search = $state<Search>();
  let recent = $state.raw(loadRecent(localStorage));
  let exists = $state.raw<boolean[]>([]);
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
  const done = $derived(listed.filter(({ file }) => reviewState(marks, file) === "reviewed").length);

  function mark(file: ChangedFile, reviewed: boolean) {
    marks = saveMark(localStorage, repository!.root, repository!.branch, file, reviewed);
  }

  function markBlock(file: ChangedFile, index: number, reviewed: boolean) {
    marks = saveBlockMark(localStorage, repository!.root, repository!.branch, file, index, reviewed);
  }

  function choose(next: ChangedFile | "plan") {
    selected = next;
    kept = undefined;
    gone = error = "";
  }

  /** Puts on screen what was just read, and watches for it to change. */
  function take(opened: Repository) {
    const files = sortByPath(opened.files).map((file) => ({
      ...file,
      blocks: file.diff ? blockKeys(readDiff(file.diff.old, file.diff.patch), file.version) : [],
    }));
    repository = { ...opened, files };
    recent = remember(localStorage, { root: opened.root, branch: opened.branch, at: Date.now() });
    marks = migrateMarks(localStorage, opened.root, opened.branch, files);
    stale = false;
    failed = "";
    stopWatching?.();
    stopWatching = watch({
      baseline: opened.state,
      state: () => invoke<string>("repository_state", { folder: opened.root }),
      paused: () => getCurrentWindow().isMinimized(),
      changed: () => (stale = true),
    });
  }

  async function refresh() {
    busy = true;
    failed = "";
    try {
      const opened = await invoke<Repository>("open_repository", { folder: repository!.root });
      // Taken now, not when the button was pressed: the reading went on meanwhile.
      const reading = view && "keep" in view ? view.keep() : undefined;
      const wasPlan = selected === "plan";
      const path = selected && selected !== "plan" ? selected.path : gone;
      // A search result outside the diff is read again, as it is now.
      const outside = selected && selected !== "plan" && selected.status === "unchanged" ? selected : undefined;
      take(opened);
      // Under the same name, or else the file it was renamed to.
      const same = (
        listed.find((item) => item.file.path === path) ?? listed.find((item) => item.file.old_path === path)
      )?.file;
      gone = !wasPlan && path && !same ? path : "";
      kept = same && reading && { ...reading, path: same.path };
      if (wasPlan && plan) selected = "plan";
      else if (gone) selected = undefined;
      else selected = same ?? (plan ? "plan" : listed[0]?.file);
      if (outside && !same) {
        selected = await unchanged(outside.path);
        gone = "";
        kept = reading && { ...reading, path: outside.path };
      }
    } catch (reason) {
      failed = String(reason);
    } finally {
      busy = false;
    }
  }

  async function openFolder(known?: string) {
    if (busy) return;
    busy = true;
    try {
      const folder = known ?? (await open({ directory: true }));
      if (folder === null) return;
      error = "";
      // Read before anything is given up: a wrong folder, or a file dropped by mistake, leaves what is open.
      const opened = await invoke<Repository>("open_repository", { folder });
      selected = undefined;
      kept = undefined;
      searching = false;
      gone = "";
      take(opened);
      selected = plan ? "plan" : listed[0]?.file;
    } catch (reason) {
      error = String(reason);
    } finally {
      busy = false;
    }
  }

  // Asked each time the start screen shows: folders come and go.
  $effect(() => {
    if (repository) return;
    const folders = recent.map((p) => p.root);
    exists = [];
    invoke<boolean[]>("existing_folders", { folders }).then((found) => (exists = found));
  });

  onMount(() => {
    const dropping = getCurrentWebview().onDragDropEvent(({ payload }) => {
      if (payload.type === "drop" && payload.paths.length) openFolder(payload.paths[0]);
    });
    return () => void dropping.then((stop) => stop());
  });

  function searchRepository() {
    searching = true;
    tick().then(() => search?.focus());
  }

  /** A file that is not in the diff, only to read. */
  async function unchanged(path: string): Promise<ChangedFile> {
    let text: string | null = null;
    let unreadable = false;
    try {
      text = await invoke<string | null>("read_file", { folder: repository!.root, path });
    } catch {
      unreadable = true;
    }
    const diff = text === null ? null : { old: text, patch: "" };
    return { path, status: "unchanged", old_path: null, diff, unreadable, version: "" };
  }

  async function openHit(hit: Hit, query: string) {
    const open = selected && selected !== "plan" && selected.path === hit.path ? selected : undefined;
    const file = listed.find((item) => item.file.path === hit.path)?.file ?? open ?? (await unchanged(hit.path));
    if (file !== selected) choose(file);
    await tick();
    if (view && "reveal" in view) view.reveal(hit.line, hit.text, query);
  }

  function closeSearch() {
    searching = false;
    view?.focus();
  }

  function keys(event: KeyboardEvent) {
    // The list of shortcuts closes itself.
    if (event.key === "Escape") {
      if (help.matches(":popover-open")) return;
      if (view && "closeFind" in view && view.closeFind()) event.preventDefault();
      else if (searching) closeSearch();
    } else if (!typing(event.target) && event.ctrlKey && !event.altKey && !event.shiftKey && event.key.toLowerCase() === "a") {
      // Left alone, the page would select the whole app.
      event.preventDefault();
      view?.selectAll();
      return;
    }
    const action = shortcut(event, typing(event.target));
    if (!action) return;
    event.preventDefault();
    if (action === "help") help.togglePopover();
    else if (action === "find") view && "find" in view && view.find();
    else if (action === "open") openFolder();
    else if (!repository || busy) return;
    else if (action === "search") searchRepository();
    else act(action);
  }

  /** A box for text. The code is one to the browser, but it is only read. */
  const typing = (target: EventTarget | null) =>
    target instanceof Element &&
    target.matches("input:not([type=checkbox]), textarea, select, [contenteditable]:not(.cm-content)");

  function act(action: Exclude<Action, "help" | "find" | "search" | "open">) {
    if (action === "plan") {
      if (plan) go("plan");
      return;
    }
    if (action === "nextBlock" || action === "previousBlock" || action === "block") {
      if (!view || !("stepBlock" in view)) return;
      if (action === "block") view.markBlock();
      else view.stepBlock(action === "nextBlock" ? 1 : -1);
      return;
    }
    const files = listed.map((item) => item.file);
    const current = selected === "plan" ? undefined : selected;
    if (action === "review") {
      // Only what is in the diff is reviewed.
      if (!current || !files.includes(current)) return;
      mark(current, true);
    }
    const next =
      action === "next" || action === "previous"
        ? neighbour(files, current, action === "next" ? 1 : -1)
        : nextPending(files, current, (file) => reviewState(marks, file) === "reviewed");
    if (next) go(next);
  }

  /** Opens from the keyboard: the focus and the list follow. */
  async function go(next: ChangedFile | "plan") {
    if (next !== selected) choose(next);
    await tick();
    view?.focus();
    document.querySelector('nav [aria-current="true"]')?.scrollIntoView({ block: "nearest" });
  }
</script>

<svelte:window onkeydown={keys} />

{#snippet item(file: ChangedFile, why: string | null)}
  {const slash = $derived(file.path.lastIndexOf("/") + 1)}
  {const review = $derived(reviewState(marks, file))}
  <li class={[review, file === selected && "open"]}>
    <button aria-current={file === selected} onclick={() => choose(file)}>
      <span class="folder">{file.path.slice(0, slash)}</span>{file.path.slice(slash)}
      {#if file.status !== "changed"}<span class="status">{file.status}</span>{/if}
      {#if file === selected && file.blocks?.length}
        {const total = $derived(file.blocks.length)}
        <span class="blocks">
          {reviewedBlocks(marks, file).filter(Boolean).length} of {total}
          {total === 1 ? "block" : "blocks"} reviewed
        </span>
      {/if}
      {#if review === "reviewed"}
        <!-- The dot and the dimming say it to the eye; this says it to a screen reader. -->
        <span class="unseen">reviewed</span>
      {:else}
        {#if why}<span class="reason">{why}</span>{/if}
        {#if review === "changed"}<span class="since">changed since you reviewed it</span>{/if}
      {/if}
    </button>
  </li>
{/snippet}

{#snippet notice()}
  <!-- In the title bar, so that nothing being read moves when it comes. -->
  <div class="notice" role="status">
    {#if error && repository}
      <span role="alert" title={error}>{error}</span>
    {/if}
    {#if stale && repository}
      {#if failed}
        <span role="alert" title={failed}>Refresh failed: {failed}</span>
      {:else}
        <span>The repository has changed.</span>
      {/if}
      <button class="primary" onclick={refresh} disabled={busy}>Refresh</button>
    {/if}
  </div>
{/snippet}

<main>
  <TitleBar
    repository={repository && { name: name ?? "", branch: repository.branch, main: repository.main, root: repository.root }}
    {busy}
    onopen={() => openFolder()}
    onsearch={searchRepository}
    {notice}
  />
  <div id="shortcuts" class="shortcuts" popover bind:this={help}>
    <h2>Shortcuts</h2>
    <dl>
      <dt><kbd>Ctrl+O</kbd></dt>
      <dd>Open folder</dd>
      <dt><kbd>J</kbd></dt>
      <dd>Next file</dd>
      <dt><kbd>K</kbd></dt>
      <dd>Previous file</dd>
      <dt><kbd>R</kbd></dt>
      <dd>Mark reviewed, then the next not reviewed</dd>
      <dt><kbd>N</kbd></dt>
      <dd>Next not reviewed</dd>
      <dt><kbd>P</kbd></dt>
      <dd>Plan</dd>
      <dt><kbd>.</kbd></dt>
      <dd>Next block</dd>
      <dt><kbd>,</kbd></dt>
      <dd>Previous block</dd>
      <dt><kbd>B</kbd></dt>
      <dd>Mark the block reviewed, then the next one</dd>
      <dt><kbd>Ctrl+A</kbd></dt>
      <dd>Select the whole file</dd>
      <dt><kbd>Ctrl+F</kbd></dt>
      <dd>Search the open file</dd>
      <dt><kbd>Ctrl+Shift+F</kbd></dt>
      <dd>Search the repository</dd>
      <dt><kbd>Enter</kbd></dt>
      <dd>Next match; with Shift, the previous one</dd>
      <dt><kbd>Esc</kbd></dt>
      <dd>Close the search</dd>
      <dt><kbd>?</kbd></dt>
      <dd>Show or hide this list</dd>
    </dl>
  </div>
  {#if repository}
    <div class="sheet">
      {#key repository.root}
        <Search
          bind:this={search}
          folder={repository.root}
          hidden={!searching}
          onopen={openHit}
          onclose={closeSearch}
        />
      {/key}
      <nav aria-labelledby="files-title" hidden={searching}>
        {#if plan}
          <button
            class="plan"
            aria-current={selected === "plan"}
            aria-keyshortcuts="p"
            onclick={() => choose("plan")}>Plan <kbd>P</kbd></button
          >
        {/if}
        <h2 id="files-title">
          {route ? "Diff map" : "Files"}
          {#if repository.files.length}<span class="count">{done} of {repository.files.length}</span>{/if}
        </h2>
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
          {const file = $derived(selected)}
          <FileView
            bind:this={view}
            {file}
            {reason}
            reviewed={reviewState(marks, file) === "reviewed"}
            onmark={(reviewed) => mark(file, reviewed)}
            kept={kept?.path === file.path ? kept : undefined}
            blocks={reviewedBlocks(marks, file)}
            onblock={(index, reviewed) => markBlock(file, index, reviewed)}
          />
        {/key}
      {:else if gone}
        <p class="gone">{gone} has no changes any more.</p>
      {/if}
    </div>
  {:else}
    <Start
      {recent}
      {exists}
      {busy}
      {error}
      onopen={openFolder}
      onremove={(root) => (recent = forget(localStorage, root))}
    />
  {/if}
</main>

<style>
  main {
    display: grid;
    grid-template: auto minmax(0, 1fr) / minmax(0, 1fr);
    height: 100vh;
  }

  /* The changes: a sheet laid on the background. */
  .sheet {
    display: grid;
    grid-template: minmax(0, 1fr) / 345px minmax(0, 1fr);
    min-height: 0;
    border-top: 1px solid var(--separator);
    border-left: 1px solid var(--separator);
    border-top-left-radius: 9px;
    background: var(--sheet);
    margin-left: 8px;
  }

  h2 {
    margin: 0;
    font-size: 14px;
    font-weight: normal;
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

  li {
    position: relative;
  }

  /* The route: one line down the files of the map, in the order to read them. */
  .route li::before {
    content: "";
    position: absolute;
    top: 0;
    bottom: 0;
    left: 17px;
    width: 2px;
    background: var(--route);
  }

  .route li.reviewed::before {
    background: var(--text);
  }

  /* One dot per file, centred on its first line: empty to review, a ring when open, full when
     reviewed. */
  li::after {
    content: "";
    position: absolute;
    top: 11px;
    left: 13px;
    box-sizing: border-box;
    width: 10px;
    height: 10px;
    border: 2px solid var(--route);
    border-radius: 50%;
    background: var(--sheet);
    pointer-events: none;
  }

  li.open::after {
    border-color: var(--text);
    background: var(--open-file);
  }

  li.reviewed::after {
    border-color: var(--text);
    background: var(--text);
  }

  li.reviewed.open::after {
    box-shadow: inset 0 0 0 1.5px var(--open-file);
  }

  li.reviewed button,
  li.reviewed .folder,
  li.reviewed .status {
    color: var(--dimmed);
  }

  .count {
    margin-left: 8px;
    color: var(--secondary);
  }

  .blocks,
  .since {
    display: block;
    color: var(--secondary);
    font: 13px "IBM Plex Sans", sans-serif;
  }

  .unseen {
    position: absolute;
    overflow: hidden;
    width: 1px;
    height: 1px;
    clip-path: inset(50%);
  }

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
    padding: 4px 12px 4px 34px;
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

  .gone {
    padding: 0 12px;
    color: var(--secondary);
  }

  .notice {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
    margin-right: 8px;
  }

  .notice span {
    overflow: hidden;
    max-width: 280px;
    text-overflow: ellipsis;
  }

  /* No room for the words in a narrow window: the button says it, and they stay for a screen reader. */
  @media (max-width: 1199px) {
    .notice span:not([role="alert"]) {
      position: absolute;
      width: 1px;
      height: 1px;
      clip-path: inset(50%);
    }

    .notice span[role="alert"] {
      max-width: 140px;
    }
  }

  .notice button {
    flex: none;
    height: 28px;
    padding: 0 12px;
    border-radius: 5px;
  }

  .shortcuts h2 {
    padding: 0;
  }

  .shortcuts {
    padding: 16px 24px;
    border: 1px solid var(--separator);
    border-radius: 7px;
    background: var(--sheet);
    color: var(--text);
  }

  dl {
    display: grid;
    grid-template-columns: auto auto;
    gap: 6px 16px;
    margin: 12px 0 0;
  }

  dt kbd {
    margin: 0;
    color: var(--text);
  }

  dd {
    margin: 0;
  }
</style>
