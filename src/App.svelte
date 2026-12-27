<script lang="ts">
  import { invoke } from "@tauri-apps/api/core";
  import { getCurrentWebview } from "@tauri-apps/api/webview";
  import { getCurrentWindow } from "@tauri-apps/api/window";
  import { open } from "@tauri-apps/plugin-dialog";
  import { onMount, tick, untrack } from "svelte";
  import { apply, leave as leaveAgent, newSession, see, type Hook } from "./agents";
  import { autoPlan, type Changes } from "./autoplan";
  import { closingQuestion, type Leaving } from "./closing";
  import { confirm } from "./confirm";
  import { blockKeys } from "./blocks";
  import { readDiff } from "./diff";
  import { showsByItself, sortByPath, type ChangedFile } from "./files";
  import FileView, { type Kept } from "./FileView.svelte";
  import { ignore, loadIgnored, reopened, seenState, splitIgnored, stopIgnoring, type State } from "./ignore";
  import Ignored from "./Ignored.svelte";
  import { afterReview, forCrivo, neighbour, nextPending, shortcut, type Action } from "./keys";
  import { clampDivide, defaultDivide, loadDivide, loadView, saveDivide, saveView, startedIn, type View } from "./layout";
  import Menu from "./Menu.svelte";
  import { migrateMarks, reviewedBlocks, reviewState, saveBlockMark, saveMark, type Marks } from "./marks";
  import { orderByMap, readPlan } from "./plan";
  import PlanView from "./PlanView.svelte";
  import { forget, loadRecent, remember } from "./recent";
  import Search, { type Hit } from "./Search.svelte";
  import Sidebar from "./Sidebar.svelte";
  import { openInstead } from "./open";
  import Start from "./Start.svelte";
  import Subagent from "./Subagent.svelte";
  import TerminalPane from "./TerminalPane.svelte";
  import { addExtra, renameExtra, type Extra, type Program } from "./terminals";
  import TitleBar from "./TitleBar.svelte";
  import { watch } from "./watch";

  type Repository = {
    root: string;
    branch: string;
    main: string;
    files: ChangedFile[];
    plan: string | null;
    plan_unreadable: boolean;
    state: State;
  };

  // `raw`: file contents are only read, never changed.
  let repository = $state.raw<Repository>();
  let selected = $state.raw<ChangedFile | "plan">();
  let view = $state<FileView | PlanView>();
  let marks = $state.raw<Marks>({});
  /** What the person asked to leave out of this repository's list. */
  let ignored = $state.raw<string[]>([]);
  let menu = $state<Menu>();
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
  let shown = $state(loadView(localStorage));
  /** Where the divider was left; null while it was not moved. */
  let left = $state(loadDivide(localStorage));
  let dragging = $state(false);
  let body = $state<HTMLElement>();
  let agent = $state<TerminalPane>();
  /** The terminals "New" opened, and each one's page. */
  let extras = $state.raw<Extra[]>([]);
  let panes = $state<Record<number, TerminalPane>>({});
  /** The folder whose agent was shown: `claude` starts then, and not before. */
  let started = $state("");
  /** `claude` is running. */
  let running = $state(false);
  /** What its hooks told of the session: its subagents and their reports. */
  let session = $state.raw(newSession());
  /** "Automatic plan": what to ask that session's Claude Code for. */
  let follow: ReturnType<typeof autoPlan>;
  /** What is on screen: "main" for Claude Code, a subagent, or "term:" and a terminal's key. */
  let chosen = $state("main");
  /** For the time the agents have been at work. */
  let now = $state(Date.now());
  const small = matchMedia("(max-width: 1439px)");
  let smallWindow = $state(small.matches);
  let question = $state<{ text: string; yes: string }>();
  let dialog: HTMLDialogElement;
  let exists = $state.raw<boolean[]>([]);
  const name = $derived(repository?.root.split("/").filter(Boolean).at(-1));
  const read = $derived(
    repository &&
      (repository.plan_unreadable
        ? { problem: ".crivo/revisao.md could not be read." }
        : readPlan(repository.plan, repository.branch)),
  );
  const plan = $derived(read && "sections" in read ? read : undefined);
  const split = $derived(splitIgnored(repository?.files ?? [], ignored));
  const listed = $derived(orderByMap(split.shown, plan?.entries ?? []));
  const divide = $derived(left ?? defaultDivide(listed.length > 0));
  const route = $derived(Boolean(plan?.entries.length));
  const mapped = $derived(listed.filter((item) => item.reason !== null));
  const off = $derived(listed.filter((item) => item.reason === null));
  const reason = $derived(listed.find((item) => item.file === selected)?.reason);
  const done = $derived(listed.filter(({ file }) => reviewState(marks, file) === "reviewed").length);
  /** Nothing has changed, and nothing is open. */
  const empty = $derived(Boolean(repository) && !plan && !gone && !searching && !selected && !split.shown.length);

  function footer(file: ChangedFile) {
    const files = listed.map((item) => item.file);
    if (!files.includes(file)) return undefined;
    const reviewed = (other: ChangedFile) => reviewState(marks, other) === "reviewed";
    const { button, next } = afterReview(files, file, reviewed);
    return {
      button,
      next: next?.path.split("/").at(-1),
      busy,
      reviewed: reviewed(file),
      onreview: () => {
        act("review");
        // With nowhere to go, the keyboard stays on the code.
        view?.focus();
      },
      onunmark: () => mark(file, false),
    };
  }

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
    ignored = loadIgnored(localStorage, opened.root);
    stale = false;
    failed = "";
    stopWatching?.();
    stopWatching = watch({
      baseline: "as opened",
      // Both seen with the rules as they are now: what is ignored changes without a word.
      state: async () => {
        const found = await invoke<State>("repository_state", { folder: opened.root });
        const seen = (state: State) => seenState(state, ignored, split.hidden);
        return seen(found) === seen(opened.state) ? "as opened" : "changed";
      },
      paused: () => getCurrentWindow().isMinimized(),
      // With nothing being read, the first changes come in without asking.
      changed: () => (showsByItself(split.shown.length, selected) && !busy ? refresh(true) : (stale = true)),
    });
  }

  /** `unasked`: nobody pressed "Refresh", so nothing being read may change. */
  async function refresh(unasked = false) {
    busy = true;
    failed = "";
    try {
      const opened = await invoke<Repository>("open_repository", { folder: repository!.root });
      // Only reading it tells whether the Plan is another, or whether another branch took it away.
      const rewritten = opened.plan !== repository!.plan || opened.branch !== repository!.branch;
      if (unasked && !showsByItself(split.shown.length, selected, rewritten)) {
        stale = true;
        return;
      }
      // Taken now, not when the button was pressed: the reading went on meanwhile.
      const reading = view && "keep" in view ? view.keep() : undefined;
      const wasPlan = selected === "plan";
      const path = selected && selected !== "plan" ? selected.path : gone;
      // A search result outside the diff is read again, as it is now.
      const outside = selected && selected !== "plan" && selected.status === "unchanged" ? selected : undefined;
      take(opened);
      // Under the same name, or else the file it was renamed to.
      const same = reopened(split, path);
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
      // Also after a refresh nobody asked for: the button stays, to try again.
      stale = true;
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
      error = await openInstead(
        () => invoke<Repository>("open_repository", { folder }),
        (opened) => !repository || opened.root === repository.root || mayEnd("folder"),
        (opened) => {
          if (opened.root !== repository?.root) extras = [];
          selected = undefined;
          kept = undefined;
          searching = false;
          gone = "";
          take(opened);
          selected = plan ? "plan" : listed[0]?.file;
        },
      );
    } catch (reason) {
      error = String(reason);
    } finally {
      busy = false;
    }
  }

  /** Asks in a dialog of the page; Escape answers no. */
  async function ask(text: string, yes: string) {
    const said = await confirm(dialog, () => {
      question = { text, yes };
      return tick();
    });
    if (!dialog.open) question = undefined;
    return said;
  }

  /** Asks before ending what runs; `true` to go ahead. */
  async function mayEnd(leaving: Leaving) {
    const lost = running ? ["Claude Code"] : [];
    for (const extra of extras) {
      const open = await losing(extra);
      if (open) lost.push(open);
    }
    const question = closingQuestion(lost, leaving, name ?? "");
    return !question || ask(question.text, question.yes);
  }

  /** What ending this terminal would lose, by name; an idle PowerShell loses nothing. */
  async function losing(extra: Extra) {
    if (!extra.open) return;
    if (extra.program !== "shell") return extra.name;
    if (await panes[extra.key]?.busy()) return `${extra.name} (running a command)`;
  }

  const termId = (extra: Extra) => `term:${extra.key}`;
  const extra = $derived(extras.find((extra) => termId(extra) === chosen));
  /** The keyboard to the terminal on screen. */
  const focusTerminal = () => (extra ? panes[extra.key] : agent)?.focus();

  function newTerminal(program: Program) {
    extras = addExtra(extras, program);
    pick(termId(extras.at(-1)!));
  }

  async function closeTerminal(key: number) {
    const closing = extras.find((extra) => extra.key === key)!;
    const open = await losing(closing);
    const question = open && closingQuestion([open], "terminal", name ?? "");
    if (question && !(await ask(question.text, question.yes))) return;
    if (chosen === termId(closing)) chosen = "main";
    extras = extras.filter((extra) => extra.key !== key);
    await tick();
    focusTerminal();
  }

  const setOpen = (key: number, open: boolean) =>
    (extras = extras.map((extra) => (extra.key === key ? { ...extra, open } : extra)));

  /** Back to the start screen. Its terminal goes with the page, and `claude` with the terminal. */
  async function closeProject() {
    if (busy) return;
    busy = true;
    try {
      if (!(await mayEnd("project"))) return;
      stopWatching?.();
      repository = selected = kept = tip = undefined;
      extras = [];
      chosen = "main";
      searching = stale = false;
      gone = error = failed = "";
    } finally {
      busy = false;
    }
  }

  function ignoreRule(rule: string) {
    ignored = ignore(localStorage, repository!.root, rule);
    if (split.hidden.some(({ file }) => file === selected)) {
      selected = plan ? "plan" : listed[0]?.file;
      kept = undefined;
    }
    // What had the focus left the list.
    tick().then(() => document.querySelector<HTMLElement>('nav[aria-labelledby] [aria-current="true"]')?.focus());
  }

  /** The keys that ask for a menu. Taken here, so as not to depend on the browser's own event. */
  const menuKey = (event: KeyboardEvent) => event.key === "ContextMenu" || (event.key === "F10" && event.shiftKey);

  /** The right button, Shift+F10 or the Menu key on a file of the list. */
  function fileMenu(event: MouseEvent | KeyboardEvent, file: ChangedFile) {
    event.preventDefault();
    tip = undefined;
    // Git follows it: it always shows.
    if (!file.untracked) return;
    const items = [
      { label: "Ignore file", onpick: () => ignoreRule(file.path) },
      ...file.folders.map((folder) => ({ label: `Ignore folder ${folder}`, onpick: () => ignoreRule(folder) })),
    ];
    menu!.show(items, event.currentTarget as Element, event instanceof MouseEvent ? { x: event.clientX, y: event.clientY } : undefined);
  }

  $effect(() => {
    const root = repository?.root ?? "";
    const view = shown;
    started = startedIn(untrack(() => started), root, view);
  });

  function show(next: View) {
    shown = next;
    saveView(localStorage, next);
    tick().then(() => (next === "agent" ? focusTerminal() : next === "changes" && focusChanges()));
  }

  /** The code, or else the list of files. */
  function focusChanges() {
    if (view) view.focus();
    else document.querySelector<HTMLElement>("nav button")?.focus();
  }

  const narrow = $derived(smallWindow || shown === "changes");
  const subagent = $derived(session.agents.find((agent) => agent.id === chosen));

  const lines = { ready: "Ready", working: "Working", asking: "Needs you", turn: "Your turn" };
  /** Claude Code's line, in the sidebar and above its terminal. */
  const mainLine = $derived(!started ? "Not started" : !running ? "Not running" : lines[session.state]);
  const mainRing = $derived(!running ? "off" : session.state === "working" ? "working" : "needs");

  function newClaude() {
    session = newSession();
    chosen = "main";
    follow = autoPlan(
      () => invoke("request_snapshot", { folder: started }),
      (before) => invoke<Changes>("request_changes", { folder: started, before }),
      () => loadIgnored(localStorage, started),
    );
  }

  function claudeRuns(yes: boolean) {
    running = yes;
    // What it started ends with it.
    if (!yes) session = apply(session, { event: "Stop", running: [] }, Date.now());
  }

  async function hooked(hook: Hook) {
    now = Date.now();
    session = apply(session, hook, now);
    const problem = await follow(hook);
    if (hook.ask === undefined) return;
    // Claude Code waits for this answer, also when there is nothing to ask.
    await invoke("hook_reply", { ask: hook.ask, problem });
    // It goes on: without this the sidebar would say "Your turn" until its next tool.
    if (problem) session = apply(session, { event: "PreToolUse" }, Date.now());
  }

  /** Another agent is chosen: the report left on screen counts as read. */
  function pick(id: string) {
    if (id !== chosen) session = leaveAgent(session, chosen, Date.now());
    chosen = id;
    if (shown === "changes") show("both");
    // A subagent's page is only read.
    if (id === "main" || id.startsWith("term:")) tick().then(focusTerminal);
  }

  const root = $derived(repository?.root);
  // Another folder: in "Changes" no new `claude` starts to clear the last one's agents. An effect,
  // to run after the old terminal is gone: what it reads while torn down is still the old session.
  $effect(() => {
    root;
    untrack(newClaude);
  });

  // A report counts as seen only if its page is on screen: in "Changes" it is not.
  $effect(() => {
    if (subagent && shown !== "changes" && subagent.ended !== undefined && !subagent.seen) {
      session = see(session, subagent.id);
    }
  });

  // The clock, only while some subagent is at work.
  $effect(() => {
    if (!session.agents.some((agent) => agent.ended === undefined)) return;
    const ticking = setInterval(() => (now = Date.now()), 1000);
    return () => clearInterval(ticking);
  });

  /** F6: out of the terminal to the changes, or back into it. */
  async function leave(inTerminal: boolean) {
    if (inTerminal ? shown === "agent" : shown === "changes") show("both");
    if (!inTerminal && subagent) {
      session = leaveAgent(session, chosen, Date.now());
      chosen = "main";
    }
    await tick();
    if (inTerminal) focusChanges();
    else focusTerminal();
  }

  /** A file named in the terminal. */
  function openNamed(path: string) {
    // An ignored one too: it is out of the list, not out of reach.
    const file = repository!.files.find((file) => file.path === path);
    if (!file) return;
    if (shown === "agent") show("both");
    searching = false;
    go(file);
  }

  function resize(percent: number | null) {
    left = percent === null ? null : clampDivide(percent);
    saveDivide(localStorage, left);
  }

  function drag(event: PointerEvent) {
    if (!dragging) return;
    const area = body!.getBoundingClientRect();
    resize(((event.clientX - area.left) / area.width) * 100);
  }

  // Asked each time the start screen shows: folders come and go.
  $effect(() => {
    if (repository) return;
    const folders = recent.map((p) => p.root);
    exists = [];
    invoke<boolean[]>("existing_folders", { folders }).then((found) => (exists = found));
  });

  onMount(() => {
    const resized = () => (smallWindow = small.matches);
    small.addEventListener("change", resized);
    const dropping = getCurrentWebview().onDragDropEvent(({ payload }) => {
      if (payload.type === "drop" && payload.paths.length) openFolder(payload.paths[0]);
    });
    const closing = getCurrentWindow().onCloseRequested(async (event) => {
      // Asked already: the answer to the question on screen is what counts.
      if (question) return event.preventDefault();
      if (!(await mayEnd("window"))) event.preventDefault();
    });
    return () => {
      small.removeEventListener("change", resized);
      Promise.all([dropping, closing]).then((stops) => stops.forEach((stop) => stop()));
    };
  });

  function searchRepository() {
    if (shown === "agent") show("both");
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
    return { path, status: "unchanged", old_path: null, diff, unreadable, untracked: false, folders: [], version: "" };
  }

  async function openHit(hit: Hit, query: string) {
    const open = selected && selected !== "plan" && selected.path === hit.path ? selected : undefined;
    const file = repository!.files.find((file) => file.path === hit.path) ?? open ?? (await unchanged(hit.path));
    if (file !== selected) choose(file);
    await tick();
    if (view && "reveal" in view) view.reveal(hit.line, hit.text, query);
  }

  function closeSearch() {
    searching = false;
    view?.focus();
  }

  function keys(event: KeyboardEvent) {
    // A reload of the page would end the session. In the terminal, Claude Code has had the key by now.
    if (event.key === "F5" || (event.ctrlKey && event.key.toLowerCase() === "r")) event.preventDefault();
    // In a menu or a list on top, the keys are its own.
    if (event.target instanceof Element && event.target.closest("[popover]")) return;
    const inTerminal = event.target instanceof Element && Boolean(event.target.closest(".xterm"));
    // Claude Code's keys are its own.
    if (inTerminal && !forCrivo(event)) return;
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
    else if (action === "agentView") show("agent");
    else if (action === "bothViews") show("both");
    else if (action === "changesView") show("changes");
    else if (action === "switch") leave(inTerminal);
    else if (action === "search") searchRepository();
    // With only the agent on screen, a key must not mark what is not seen.
    else if (shown !== "agent") act(action);
  }

  /** A box for text. The code is one to the browser, but it is only read. */
  const typing = (target: EventTarget | null) =>
    target instanceof Element &&
    target.matches("input:not([type=checkbox]), textarea, select, [contenteditable]:not(.cm-content)");

  function act(action: Exclude<Action, "help" | "find" | "search" | "open" | "switch" | `${View}View` | "bothViews">) {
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

  let tip = $state<{ text: string; top: number }>();

  /** Beside `event`'s button, level with it. */
  function hint(event: Event, text: string) {
    const button = event.currentTarget as HTMLElement;
    const sheet = button.closest(".sheet")!;
    tip = { text, top: button.getBoundingClientRect().top - sheet.getBoundingClientRect().top + 6 };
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
    <button
      aria-current={file === selected}
      onclick={() => choose(file)}
      onpointerenter={(event) => hint(event, file.path)}
      onfocus={(event) => hint(event, file.path)}
      onpointerleave={() => (tip = undefined)}
      onblur={() => (tip = undefined)}
      oncontextmenu={(event) => fileMenu(event, file)}
      onkeydown={(event) => menuKey(event) && fileMenu(event, file)}
    >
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

<!-- A button, so that with only the dots showing its words can be reached by the keyboard too. -->
{#snippet note(text: string, mark: string)}
  <button
    type="button"
    class="note"
    data-mark={mark}
    onpointerenter={(event) => hint(event, text)}
    onfocus={(event) => hint(event, text)}
    onpointerleave={() => (tip = undefined)}
    onblur={() => (tip = undefined)}>{text}</button
  >
{/snippet}

{#snippet views()}
  <div class="views" role="group" aria-label="What to show">
    {#each [["agent", "Agent"], ["both", "Both"], ["changes", "Changes"]] as const as [value, label], i (value)}
      <button aria-pressed={shown === value} aria-keyshortcuts="Control+{i + 1}" onclick={() => show(value)}>{label}</button>
    {/each}
  </div>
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
      <button class="primary" onclick={() => refresh()} disabled={busy}>Refresh</button>
    {/if}
  </div>
{/snippet}

<main>
  <TitleBar
    repository={repository && { name: name ?? "", branch: repository.branch, main: repository.main, root: repository.root }}
    {busy}
    onopen={() => openFolder()}
    onclose={closeProject}
    onsearch={searchRepository}
    {notice}
    views={repository ? views : undefined}
  />
  <dialog bind:this={dialog} aria-labelledby="question">
    <form method="dialog">
      <p id="question">{question?.text}</p>
      <!-- First, so that it has the focus: Enter by habit ends nothing. -->
      <button value="no">Cancel</button>
      <button class="primary" value="yes">{question?.yes}</button>
    </form>
  </dialog>
  <div id="shortcuts" class="shortcuts" popover bind:this={help}>
    <h2>Shortcuts</h2>
    <dl>
      <dt><kbd>Ctrl+O</kbd></dt>
      <dd>Open folder</dd>
      <dt><kbd>Ctrl+1 2 3</kbd></dt>
      <dd>Agent, both, changes</dd>
      <dt><kbd>F6</kbd></dt>
      <dd>Leave the terminal, or go back to it</dd>
      <dt><kbd>Shift+Enter</kbd></dt>
      <dd>In the terminal, a new line</dd>
      <dt><kbd>F2</kbd></dt>
      <dd>In the sidebar, rename the terminal</dd>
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
    <div class="project">
    <Sidebar
      agents={session.agents}
      asks={session.asks}
      selected={chosen}
      main={{ line: mainLine, ring: mainRing }}
      {extras}
      {now}
      {narrow}
      onpick={pick}
      installed={() => invoke<Program[]>("installed_agents")}
      onnew={newTerminal}
      onclose={closeTerminal}
      onrename={(key, name) => (extras = renameExtra(extras, key, name))}
    />
    <div class="body" bind:this={body}>
    {#if started === repository.root}
      <div class="agent" hidden={shown === "changes"} style:flex={shown === "both" ? `0 0 ${divide}%` : "1"}>
        <!-- Hidden and not removed: the terminal goes on behind a subagent's page. -->
        <div class="terminal" hidden={Boolean(subagent || extra)}>
          {#key repository.root}
            <TerminalPane
              bind:this={agent}
              program="main"
              title="Claude Code"
              folder={repository.root}
              paths={repository.files.map((file) => file.path)}
              onopen={openNamed}
              onrunning={claudeRuns}
              onstart={newClaude}
              onhook={hooked}
              status={mainLine}
            />
          {/key}
        </div>
        {#each extras as item (item.key)}
          <div class="terminal" hidden={chosen !== termId(item)}>
            <TerminalPane
              bind:this={panes[item.key]}
              program={item.program}
              title={item.name}
              folder={repository.root}
              paths={repository.files.map((file) => file.path)}
              onopen={openNamed}
              onrunning={(open) => setOpen(item.key, open)}
              status={item.open ? "Open" : "Closed"}
              focused
            />
          </div>
        {/each}
        {#if subagent}
          <Subagent agent={subagent} folder={repository.root} {now} />
        {/if}
      </div>
    {/if}
    {#if shown === "both"}
      <!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
      <div
        class={["divider", dragging && "dragging"]}
        role="separator"
        aria-orientation="vertical"
        aria-label="Resize agent and changes"
        aria-valuenow={Math.round(divide)}
        aria-valuemin="20"
        aria-valuemax="78"
        tabindex="0"
        onpointerdown={(event) => {
          event.preventDefault();
          event.currentTarget.focus();
          event.currentTarget.setPointerCapture(event.pointerId);
          dragging = true;
        }}
        onpointermove={drag}
        onlostpointercapture={() => (dragging = false)}
        ondblclick={() => resize(null)}
        onkeydown={(event) => {
          const step = { ArrowLeft: -2, ArrowRight: 2 }[event.key];
          if (!step) return;
          event.preventDefault();
          resize(divide + step);
        }}
      >
        <i></i><i></i><i></i>
      </div>
    {/if}
    <div class={["sheet", searching && "searching"]} hidden={shown === "agent"}>
      {#key repository.root}
        <Search
          bind:this={search}
          folder={repository.root}
          hidden={!searching}
          onopen={openHit}
          onclose={closeSearch}
        />
      {/key}
      <nav aria-labelledby="files-title" hidden={searching || (empty && !split.hidden.length)}>
        {#if plan}
          <button
            class="plan"
            aria-current={selected === "plan"}
            aria-keyshortcuts="p"
            onclick={() => choose("plan")}
            onpointerenter={(event) => hint(event, "Plan")}
            onfocus={(event) => hint(event, "Plan")}
            onpointerleave={() => (tip = undefined)}
            onblur={() => (tip = undefined)}><span class="title">Plan</span> <kbd>P</kbd></button
          >
        {/if}
        <h2 id="files-title">
          <span class="title">{route ? "Diff map" : "Files"}</span>
          {#if split.shown.length}<span class="count">{done} of {split.shown.length}</span>{/if}
        </h2>
        {#if read && "problem" in read}
          {@render note(`No plan. ${read.problem}`, "!")}
        {:else if !route}
          {@render note("The diff map has not been written yet.", "!")}
        {/if}
        {#if split.shown.length === 0}
          {@render note("No changes yet", "–")}
        {:else if route}
          <ul class="route">
            {#each mapped as { file, reason } (file.path)}
              {@render item(file, reason)}
            {/each}
          </ul>
          {#if off.length}
            {@render note("Off the map: the agent gave no reason for these", "–")}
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
        <Ignored
          hidden={split.hidden}
          onstop={(rules) => (ignored = stopIgnoring(localStorage, repository!.root, rules))}
        />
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
            offMap={route && off.some((item) => item.file === file)}
            footer={footer(file)}
            kept={kept?.path === file.path ? kept : undefined}
            blocks={reviewedBlocks(marks, file)}
            onblock={(index, reviewed) => markBlock(file, index, reviewed)}
          />
        {/key}
      {:else if gone}
        <p class="gone">{gone} has no changes any more.</p>
      {:else if empty}
        <div class={["nothing", !split.hidden.length && "alone"]}>
          <span class="route-ahead" aria-hidden="true"></span>
          <div>
            <h2>No changes yet</h2>
            <p>{split.hidden.length ? "Apart from the ignored files, this" : "This"} branch matches {repository.main}. When the agent edits a file, it appears here with the reason it changed.</p>
          </div>
        </div>
      {/if}
      {#if tip}
        <!-- With only the dots showing, the name of the one pointed at or reached by the keyboard. -->
        <span class="tip" aria-hidden="true" style:top="{tip.top}px">{tip.text}</span>
      {/if}
    </div>
    </div>
    </div>
    <Menu bind:this={menu} label="Ignore" />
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

  .project {
    display: flex;
    min-width: 0;
    min-height: 0;
  }

  .body {
    display: flex;
    flex: 1;
    min-width: 0;
    min-height: 0;
  }

  .terminal {
    height: 100%;
  }

  .terminal[hidden] {
    display: none;
  }

  .agent {
    min-width: 0;
    min-height: 0;
  }

  .agent[hidden],
  .sheet[hidden] {
    display: none;
  }

  .divider {
    display: flex;
    flex: none;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 5px;
    width: 14px;
    cursor: col-resize;
    touch-action: none;
  }

  .divider i {
    width: 5px;
    height: 5px;
    border-radius: 50%;
    background: var(--route);
  }

  .divider.dragging i {
    background: var(--text);
  }

  dialog {
    max-width: 420px;
    padding: 20px 24px;
    border: 1px solid var(--separator);
    border-radius: 9px;
    background: var(--sheet);
    color: var(--text);
  }

  dialog::backdrop {
    background: #0008;
  }

  dialog p {
    margin: 0 0 18px;
    font-size: 14.5px;
  }

  dialog button {
    height: 32px;
    margin-right: 8px;
    padding: 0 14px;
    border-radius: 6px;
  }

  dialog button:not(.primary) {
    border: 1px solid var(--route);
    background: none;
    color: inherit;
  }

  /* The changes: a sheet laid on the background. */
  .sheet {
    flex: 1;
    position: relative;
    container-type: inline-size;
    display: grid;
    grid-template: minmax(0, 1fr) / auto minmax(0, 1fr);
    min-width: 0;
    min-height: 0;
    border-top: 1px solid var(--separator);
    border-left: 1px solid var(--separator);
    border-top-left-radius: 9px;
    background: var(--sheet);
  }

  .sheet:first-child {
    margin-left: 8px;
  }

  h2 {
    display: flex;
    justify-content: space-between;
    gap: 8px;
    margin: 0;
    font-size: 14px;
    font-weight: normal;
  }

  .plan {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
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
    display: block;
    width: 100%;
    margin: 8px 0;
    padding: 0 12px;
    border: none;
    background: none;
    color: var(--secondary);
    text-align: left;
    cursor: default;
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
    /* It crosses the dot, which with only the dots showing is all there is to click. */
    pointer-events: none;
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
    color: var(--secondary);
    white-space: nowrap;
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

  nav,
  .sheet > :global(aside) {
    width: 345px;
  }

  .searching > :global(aside) {
    width: min(345px, 60cqi);
  }

  .nothing.alone {
    grid-column: 1 / -1;
  }

  .nothing {
    display: flex;
    align-self: center;
    gap: 24px;
    max-width: 460px;
    padding: 0 clamp(32px, 4vw, 72px) 8vh;
  }

  /* The route that is to come: two files of the map, still empty. */
  .route-ahead {
    display: flex;
    flex: none;
    flex-direction: column;
    justify-content: space-between;
    width: 15px;
    margin: 9px 0;
    background: linear-gradient(var(--separator), var(--separator)) center / 2px calc(100% - 30px) no-repeat;
  }

  .route-ahead::before,
  .route-ahead::after {
    content: "";
    box-sizing: border-box;
    height: 15px;
    border: 2px solid var(--route);
    border-radius: 50%;
  }

  .route-ahead::after {
    border-color: var(--separator);
  }

  .nothing h2 {
    margin: 0 0 10px;
    padding: 0;
    font-size: 25px;
    line-height: 1.3;
  }

  .nothing p {
    margin: 0;
    color: var(--secondary);
    font-size: 15.5px;
    line-height: 1.6;
  }

  .tip {
    display: none;
  }

  /* Little room for the changes: the map keeps only its dots, and the names show one at a time. */
  @container (max-width: 879px) {
    nav {
      width: 60px;
      scrollbar-width: none;
    }

    nav .title,
    nav li button > * {
      position: absolute;
      overflow: hidden;
      width: 1px;
      height: 1px;
      clip-path: inset(50%);
    }

    /* Only the mark: the words show beside it. */
    .note {
      padding: 0;
      font-size: 0;
      text-align: center;
    }

    .note::after {
      content: attr(data-mark);
      font-size: 13px;
    }

    nav h2,
    .plan {
      justify-content: center;
      padding: 0;
    }

    .count {
      font-size: 13px;
    }

    .plan kbd {
      margin: 0;
    }

    /* The names are still there to be read out. */
    nav li button {
      height: 36px;
      overflow: hidden;
      padding: 0;
      font-size: 0;
    }

    nav li::after {
      left: 25px;
      top: 13px;
    }

    nav .route li::before {
      left: 29px;
    }

    .tip {
      display: block;
      position: absolute;
      z-index: 20;
      left: 64px;
      padding: 2px 8px;
      border: 1px solid var(--separator);
      border-radius: 5px;
      background: var(--open-file);
      font: 13px/1.5 "IBM Plex Mono", monospace;
      width: max-content;
      max-width: 320px;
      pointer-events: none;
    }
  }

  nav {
    overflow-y: auto;
    padding: 8px 0;
    border-right: 1px solid var(--separator);
  }

  h2 {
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

  .views {
    display: flex;
    gap: 2px;
    padding: 3px;
    border-radius: 8px;
    background: var(--chosen);
  }

  .views button {
    height: 28px;
    padding: 0 18px;
    border: none;
    border-radius: 6px;
    background: none;
    color: var(--secondary);
  }

  .views button[aria-pressed="true"] {
    background: var(--route);
    color: var(--text);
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
