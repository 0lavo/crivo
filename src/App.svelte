<script lang="ts">
  import { invoke } from "@tauri-apps/api/core";
  import { getCurrentWebview } from "@tauri-apps/api/webview";
  import { getCurrentWindow, UserAttentionType } from "@tauri-apps/api/window";
  import { open } from "@tauri-apps/plugin-dialog";
  import { onMount, tick, untrack } from "svelte";
  import type { Hook } from "./agents";
  import type { Changes } from "./autoplan";
  import { claudeSession, pasteBlocked, shownAs } from "./claude";
  import { closingQuestion, type Leaving } from "./closing";
  import { confirm } from "./confirm";
  import { askingToTrust } from "./open";
  import type { ChangedFile } from "./files";
  import { nameParts } from "./paths";
  import FileView from "./FileView.svelte";
  import type { Draft } from "./comment";
  import { loadSettings, saveSettings } from "./settings";
  import Settings from "./Settings.svelte";
  import { loadIgnored, type State } from "./ignore";
  import Ignored from "./Ignored.svelte";
  import { afterReview, forCrivo, neighbour, nextPending, shortcut, underList, type Action, boxOrder, escapes } from "./keys";
  import { clampDivide, defaultDivide, loadDivide, loadView, saveDivide, saveView, startedIn, type View } from "./layout";
  import Menu from "./Menu.svelte";
  import { reviewedBlocks, reviewState } from "./marks";
  import PlanView from "./PlanView.svelte";
  import { listOf, planOf, projectReading, type Repository } from "./reading";
  import Search, { type Hit } from "./Search.svelte";
  import Sidebar from "./Sidebar.svelte";
  import Start from "./Start.svelte";
  import Subagent from "./Subagent.svelte";
  import TerminalPane from "./TerminalPane.svelte";
  import { addExtra, chosenAfterStart, conversationName, renameExtra, talkingTo, termId, type Extra, type Program } from "./terminals";
  import TitleBar from "./TitleBar.svelte";
  import { none, scroll, vimKey, type Command } from "./vim";
  import Icon from "./Icon.svelte";
  import Tree from "./Tree.svelte";
  import type { Entry } from "./tree";

  const project = projectReading({
    open: (folder) =>
      askingToTrust(
        () => invoke<Repository>("open_repository", { folder }),
        (asked) => ask(`${asked}\n\nOpen it only if you trust where it came from.`, "Open anyway"),
        (asked) => invoke("trust_repository", { asked }),
      ),
    state: (folder) => invoke<State>("repository_state", { folder }),
    read: (folder, path) => invoke<string | null>("read_file", { folder, path }),
    list: (folder, path) => invoke<Entry[]>("list_folder", { folder, path }),
    minimised: () => getCurrentWindow().isMinimized(),
    store: localStorage,
    now: () => Date.now(),
    position: () => (view && "keep" in view ? view.keep() : undefined),
    changed: (next) => (reading = next),
  });
  // `raw`: file contents are only read, never changed.
  let reading = $state.raw(project.now);
  const repository = $derived(reading.repository);
  const selected = $derived(reading.selected);
  const side = $derived(reading.side);
  const marks = $derived(reading.marks);
  const ignored = $derived(reading.ignored);
  const busy = $derived(reading.busy);
  const stale = $derived(reading.stale);
  const failed = $derived(reading.failed);
  const gone = $derived(reading.gone);
  const kept = $derived(reading.kept);
  const error = $derived(reading.error);
  const recent = $derived(reading.recent);
  let view = $state<FileView | PlanView>();
  let menu = $state<Menu>();
  let help: HTMLElement;
  let searching = $state(false);
  let search = $state<Search>();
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
  const claude = claudeSession({
    snapshot: () => invoke("request_snapshot", { folder: started }),
    changes: (before) => invoke<Changes>("request_changes", { folder: started, before }),
    ignored: () => loadIgnored(localStorage, started),
    reply: (ask, problem) => invoke("hook_reply", { ask, problem }),
    now: () => Date.now(),
    changed: (next) => (main = next),
    needsYou: () => {
      // In front of the person already: it is on the screen.
      if (document.hasFocus()) return;
      if (settings.flash) getCurrentWindow().requestUserAttention(UserAttentionType.Informational);
    },
  });
  let settings = $state(loadSettings(localStorage));
  $effect(() => {
    saveSettings(localStorage, settings);
    const { style } = document.documentElement;
    style.setProperty("--code-size", `${settings.codeSize}px`);
    style.setProperty("--tab-width", `${settings.tabWidth}`);
    document.documentElement.toggleAttribute("data-vim", settings.vim);
  });
  let main = $state.raw(claude.now);
  const session = $derived(main.session);
  const running = $derived(main.running);
  /** What is on screen: "main" for Claude Code, a subagent, or "term:" and a terminal's key. */
  let chosen = $state("main");
  /** The main Claude Code's name: the person's, else what it calls the conversation. */
  let givenName = $state("");
  let ownName = $state("");
  const mainName = $derived(givenName || ownName || "Claude Code");
  /** For the time the agents have been at work. */
  let now = $state(Date.now());
  const small = matchMedia("(max-width: 1439px)");
  let smallWindow = $state(small.matches);
  let question = $state<{ text: string; yes: string }>();
  let dialog: HTMLDialogElement;
  let exists = $state.raw<boolean[]>([]);
  const name = $derived(repository?.root.split("/").filter(Boolean).at(-1));
  const read = $derived(planOf(repository));
  const list = $derived(listOf(repository, ignored));
  const plan = $derived(list.plan);
  const split = $derived(list.split);
  const listed = $derived(list.listed);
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

  const { choose, mark, markBlock } = project;

  function openFolder(known?: string) {
    return project.open(
      async () => known ?? (await open({ directory: true })),
      async (opened) => {
        if (repository && opened.root !== repository.root) {
          if (!(await mayEnd("folder"))) return false;
          extras = [];
          givenName = "";
        }
        searching = false;
        return true;
      },
    );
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

  const extra = $derived(extras.find((extra) => termId(extra) === chosen));

  /** The agent of "New" last looked at, which a Comment goes to; nothing for Claude Code itself. */
  let talking = $state<number>();
  const target = $derived(extras.find((extra) => extra.key === talking));
  const to = $derived(target?.name ?? "Claude Code");
  const blocked = $derived(
    target ? (target.open ? undefined : `${target.name} is not running.`) : pasteBlocked(main, Boolean(started)),
  );
  let report = $state<Subagent>();
  // Whatever put it on screen: a pick, Alt+S or a terminal closed.
  $effect(() => {
    const next = chosen;
    talking = talkingTo(extras, next, untrack(() => talking));
  });
  /** The boxes a key pressed on `target` may act on, those on screen. */
  const boxes = (target: EventTarget | null) =>
    boxOrder(shown, target instanceof Element && Boolean(target.closest(".agent"))).map((side) =>
      side === "report" ? report : view,
    );

  /** Into that agent's input, with the keyboard there: Enter sends it. */
  function comment(text: string) {
    const pane = target ? panes[target.key] : agent;
    if (blocked || !pane?.paste(text)) return false;
    claude.leave(chosen);
    chosen = target ? termId(target) : "main";
    if (shown === "changes") show("both");
    // After the box closes, which gives the focus back to what was read.
    tick().then(focusTerminal);
    return true;
  }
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
    if (!(await project.close(() => mayEnd("project")))) return;
    tip = undefined;
    extras = [];
    givenName = "";
    chosen = "main";
    searching = false;
  }

  function ignoreRule(rule: string) {
    project.ignore(rule);
    // What had the focus left the list.
    tick().then(() => document.querySelector<HTMLElement>('nav.listing [aria-current="true"]')?.focus());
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
  // An effect, not `show`: it runs once the code is on screen, to read where the person was.
  $effect(() => {
    const code = shown !== "agent";
    untrack(async () => {
      if (!(await project.showCode(code))) return;
      // The code was drawn anew, so the focus `show` had put in it is gone.
      await tick();
      if (document.activeElement === document.body) focusChanges();
    });
  });

  function show(next: View) {
    shown = next;
    saveView(localStorage, next);
    tick().then(() => (next === "agent" ? focusTerminal() : next === "changes" && focusChanges()));
  }

  /** The code, or else the list of files. */
  function focusChanges() {
    if (view) view.focus();
    else document.querySelector<HTMLElement>("nav.listing button")?.focus();
  }

  const narrow = $derived(smallWindow || shown === "changes");
  const subagent = $derived(session.agents.find((agent) => agent.id === chosen));

  /** Claude Code's line, in the sidebar and above its terminal. */
  const shownMain = $derived(shownAs(main, Boolean(started)));

  function newClaude() {
    claude.start();
    ownName = "";
    chosen = chosenAfterStart(extras, chosen);
  }

  function hooked(hook: Hook) {
    now = Date.now();
    claude.hook(hook);
  }

  /** Another agent is chosen: the report left on screen counts as read. */
  function pick(id: string) {
    if (id !== chosen) claude.leave(chosen);
    chosen = id;
    if (shown === "changes") show("both");
    // A subagent's page is only read.
    if (id === "main" || id.startsWith("term:")) tick().then(focusTerminal);
  }

  const root = $derived(repository?.root);
  /** Half-written Comments: they last as long as the project is open. */
  const drafts = $derived.by(() => {
    void root;
    return new Map<string, Draft>();
  });
  // Another folder: in "Changes" no new `claude` starts to clear the last one's agents. An effect,
  // to run after the old terminal is gone: what it reads while torn down is still the old session.
  $effect(() => {
    root;
    untrack(newClaude);
  });

  // A report counts as seen only if its page is on screen: in "Changes" it is not.
  $effect(() => {
    if (subagent && shown !== "changes" && subagent.ended !== undefined && !subagent.seen) {
      claude.see(subagent.id);
    }
  });

  // The clock, only while some subagent is at work.
  $effect(() => {
    if (!session.agents.some((agent) => agent.ended === undefined)) return;
    const ticking = setInterval(() => (now = Date.now()), 1000);
    return () => clearInterval(ticking);
  });

  /** Alt+S: out of the terminal to the changes, or back into it. */
  async function leave(inTerminal: boolean) {
    if (inTerminal ? shown === "agent" : shown === "changes") show("both");
    if (!inTerminal && subagent) {
      claude.leave(chosen);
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
      if (payload.type !== "drop" || !payload.paths.length) return;
      // Its position is in the screen's pixels, the page's are zoomed and scaled.
      const { x, y } = payload.position;
      // On a terminal it is for the program in it; anywhere else, a folder to open.
      if (document.elementFromPoint(x / devicePixelRatio, y / devicePixelRatio)?.closest(".terminal")) {
        (extra ? panes[extra.key] : agent)?.drop(payload.paths);
      } else openFolder(payload.paths[0]);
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

  async function openHit(hit: Hit, query: string) {
    await project.openPath(hit.path);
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
    // In a menu or a list on top, the keys are its own. Not in the shortcuts: "?" still closes them.
    const list = event.target instanceof Element && event.target.closest("[popover]");
    if (list && list !== help) return;
    const inTerminal = event.target instanceof Element && Boolean(event.target.closest(".xterm"));
    // Claude Code's keys are its own.
    if (inTerminal && !forCrivo(event)) return;
    // A click on an empty part of a list leaves the focus outside it, over what it covers.
    if (document.querySelector("[popover]:popover-open")) {
      const does = underList(event);
      if (does) event.preventDefault();
      if (does === "help") help.togglePopover();
      return;
    }
    if (settings.vim && vimKeys(event)) return;
    if (event.key === "Escape") {
      // A question on top: Escape is its answer.
      if (document.querySelector("dialog[open]")) return;
      const target = event.target instanceof Element ? event.target : null;
      const side = escapes(shown, Boolean(target?.closest(".agent")), Boolean(target?.closest('[role="search"]')));
      if (side && (side === "report" ? report : view)?.closeComment()) event.preventDefault();
      else if (view && "closeFind" in view && view.closeFind()) event.preventDefault();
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
    else if (action === "comment") boxes(event.target).some((box) => box?.comment());
    else if (action === "search") searchRepository();
    // With only the agent on screen, a key must not mark what is not seen.
    else if (shown !== "agent") act(action);
  }

  let typed = none;

  /** With "Vim motions", on the code and on a page that is only read. Whether the key was taken. */
  function vimKeys(event: KeyboardEvent) {
    if (event.altKey || event.metaKey || !(event.target instanceof Element)) return false;
    // The tree answered it: not the next file as well.
    if (event.defaultPrevented && event.target.closest('[role="tree"]')) return true;
    const page = event.target.closest<HTMLElement>(".reading");
    if (!page && !event.target.closest(".cm-content")) return false;
    // On the US International keyboard "^" waits for a letter to put it on.
    const key = event.key === "Dead" && event.shiftKey && event.code === "Digit6" ? "^" : event.key;
    const done = vimKey(typed, key, event.ctrlKey);
    typed = done?.keys ?? none;
    if (!done) return false;
    // Half typed: a count, or the first of two keys.
    if (done.command ? !obey(done.command, page, event.repeat) : event.key === "Shift" || event.key === "Control") return false;
    event.preventDefault();
    return true;
  }

  function obey(command: Command, page: HTMLElement | null, repeat: boolean) {
    if ("run" in command && command.run !== "copy" && command.run !== "find") {
      // Held down, a key must not mark what was never seen.
      if (command.run === "block" && repeat) return true;
      if (shown !== "agent") act(command.run);
      return true;
    }
    if (!page) return Boolean(view && "vim" in view && view.vim(command));
    return scroll(command, page);
  }

  /** A box for text. The code is one to the browser, but it is only read. */
  const typing = (target: EventTarget | null) =>
    target instanceof Element &&
    target.matches("input:not([type=checkbox]), textarea, select, [contenteditable]:not(.cm-content)");

  function act(action: Exclude<Action, "help" | "find" | "search" | "open" | "switch" | `${View}View` | "bothViews" | "comment">) {
    // Vim's keys come here too: none acts on what is still being read in.
    if (!repository || busy) return;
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
      // Only what is in the diff is reviewed, and the formatted page does not show it.
      if (view && "isPreviewing" in view && view.isPreviewing()) return;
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
  {const name = $derived(nameParts(file.path))}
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
      <span class="folder">{#each name.folders as folder, i (i)}{folder}<wbr />{/each}</span><span class="file-name">{name.stem}<span class="extension">{name.extension}</span></span>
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
  <div class="views segments" role="group" aria-label="What to show">
    {#each [["agent", "Agent"], ["both", "Both"], ["changes", "Code"]] as const as [value, label], i (value)}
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
    {#if stale && repository && shown !== "agent"}
      {#if failed}
        <span role="alert" title={failed}>Refresh failed: {failed}</span>
      {:else}
        <span>The repository has changed.</span>
      {/if}
      <button class="primary" onclick={() => project.refresh()} disabled={busy}>Refresh</button>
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
  <Settings bind:settings />
  <dialog bind:this={dialog} aria-labelledby="question">
    <form method="dialog">
      <p id="question">{question?.text}</p>
      <!-- First, so that it has the focus: Enter by habit ends nothing. -->
      <button value="no">Cancel</button>
      <button class="danger" value="yes">{question?.yes}</button>
    </form>
  </dialog>
  <!-- svelte-ignore a11y_autofocus (left in the code, the editor would have the keys before this page) -->
  <div id="shortcuts" class="shortcuts" popover tabindex="-1" autofocus bind:this={help}>
    <h2>Shortcuts</h2>
    <dl>
      <dt><kbd>Ctrl+O</kbd></dt>
      <dd>Open folder</dd>
      <dt><kbd>Ctrl+1 2 3</kbd></dt>
      <dd>Agent, both, code</dd>
      <dt><kbd>Alt+S</kbd></dt>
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
      <dt><kbd>{settings.vim ? "Shift+B" : "B"}</kbd></dt>
      <dd>Mark the block reviewed, then the next one</dd>
      <dt><kbd>C</kbd></dt>
      <dd>Comment on the selected lines, for Claude Code</dd>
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
      <dt><kbd>Ctrl + −</kbd></dt>
      <dd>Larger or smaller; Ctrl+0 restores</dd>
      <dt><kbd>?</kbd></dt>
      <dd>Show or hide this list</dd>
      {#if settings.vim}
        <dt><kbd>h j k l</kbd></dt>
        <dd>Vim, in the code: move, with a count before; on a page, j and k scroll</dd>
        <dt><kbd>w b e 0 ^ $</kbd></dt>
        <dd>By word, and to the ends of the line</dd>
        <dt><kbd>gg G {"{ }"}</kbd></dt>
        <dd>First line, last or counted one, and by paragraph</dd>
        <dt><kbd>Ctrl+D Ctrl+U</kbd></dt>
        <dd>Half a screen down or up</dd>
        <dt><kbd>v V y</kbd></dt>
        <dd>Select characters or lines, and copy them</dd>
        <dt><kbd>/</kbd></dt>
        <dd>Search the open file</dd>
        <dt><kbd>]c [c m</kbd></dt>
        <dd>Next block, previous block, mark it reviewed</dd>
        <dt><kbd>J K</kbd></dt>
        <dd>Next and previous file</dd>
      {/if}
    </dl>
  </div>
  {#if repository}
    <div class="project">
    <Sidebar
      agents={session.agents}
      asks={session.asks}
      selected={chosen}
      main={{ ...shownMain, name: mainName }}
      {extras}
      {now}
      {narrow}
      onpick={pick}
      installed={() => invoke<Program[]>("installed_agents")}
      onnew={newTerminal}
      onclose={closeTerminal}
      onrename={(key, name) => (extras = renameExtra(extras, key, name))}
      onrenamemain={(name) => (givenName = name.trim())}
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
              size={settings.terminalSize}
              title={mainName}
              folder={repository.root}
              paths={repository.files.map((file) => file.path)}
              onopen={openNamed}
              onrunning={claude.running}
              onstart={newClaude}
              onhook={hooked}
              ontitle={(title) => (ownName = conversationName(title) ?? ownName)}
              status={shownMain.line}
            />
          {/key}
        </div>
        {#each extras as item (item.key)}
          <div class="terminal" hidden={chosen !== termId(item)}>
            <TerminalPane
              bind:this={panes[item.key]}
              program={item.program}
              size={settings.terminalSize}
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
          <Subagent
            bind:this={report}
            agent={subagent}
            folder={repository.root}
            {now}
            {to}
            {blocked}
            {drafts}
            oncomment={comment}
          />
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
      <nav
        class={["listing", `of-${side}`]}
        aria-label={side === "project" ? "Project" : route ? "Diff map" : "Files"}
        hidden={searching}
      >
        <div class="sides segments" role="group" aria-label="What to list">
          <button title={route ? "Diff map" : "Files"} aria-pressed={side === "map"} onclick={() => project.showSide("map")}>
            <Icon name="route" /><span>{route ? "Diff map" : "Files"}</span>
          </button>
          <button title="Project" aria-pressed={side === "project"} onclick={() => project.showSide("project")}>
            <Icon name="folder" /><span>Project</span>
          </button>
        </div>
        {#key repository.root}
          <div hidden={side !== "project"}>
            <Tree
              folders={reading.folders}
              onexpand={project.listFolder}
              changed={new Map(split.shown.map((file) => [file.path, file.status]))}
              selected={selected && selected !== "plan" ? selected.path : undefined}
              onopen={project.openPath}
            />
          </div>
        {/key}
        <div hidden={side !== "map"}>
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
        {#if split.shown.length}<p class="count">{done} of {split.shown.length}</p>{/if}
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
          onstop={project.stopIgnoring}
        />
        </div>
      </nav>
      {#if selected === "plan" && plan}
        <PlanView
          bind:this={view}
          sections={plan.sections}
          {to}
          {blocked}
          {drafts}
          oncomment={comment}
          onwrite={() => {
            if (!started) show("both");
          }}
        />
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
            {to}
            {blocked}
            {drafts}
            oncomment={comment}
            onwrite={() => {
              // Claude Code starts when its terminal shows: it must be there to paste into.
              if (!started) show("both");
            }}
          />
        {/key}
      {:else if gone}
        <p class="gone">{gone} has no changes any more.</p>
      {:else if empty}
        <div class="nothing">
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
      onremove={project.forget}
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
    position: relative;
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

  /* 20 px to take hold of, over what is on each side. */
  .divider::after {
    content: "";
    position: absolute;
    z-index: 4;
    inset: 0 -3px;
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
    /* A question can list what it is about, one to a line. */
    white-space: pre-line;
    overflow-wrap: anywhere;
    margin: 0 0 18px;
    font-size: 14px;
  }

  dialog button {
    height: 30px;
    margin-right: 8px;
    padding: 0 14px;
  }

  /* It ends something: never the button that stands out. */
  dialog .danger {
    border-color: var(--removed-bar);
    color: var(--removed-sign);
  }

  dialog .danger:hover {
    background: var(--removed);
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
    font-size: 14px;
    line-height: 24px;
    text-align: left;
  }

  kbd {
    margin-left: 8px;
    color: var(--dimmed);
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
    font: 15px/1.45 "Source Serif 4", serif;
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
    background: var(--accent);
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

  /* A little larger than the others, so that more of the white shows: the outline grows it where
     it is, wide or narrow. */
  li.reviewed::after {
    border-color: var(--accent);
    background: var(--accent);
    outline: 1px solid var(--accent);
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
    margin: 0;
    padding: 0 12px;
    color: var(--secondary);
    text-align: right;
    white-space: nowrap;
  }

  .sides {
    margin: 0 8px 8px;
  }

  .sides button {
    flex: 1;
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
    width: 280px;
  }

  .sheet > :global(aside) {
    width: 345px;
  }

  .searching > :global(aside) {
    width: min(345px, 60cqi);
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
    font-size: 26px;
    line-height: 1.3;
  }

  .nothing p {
    margin: 0;
    color: var(--secondary);
    font-size: 15px;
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
    nav .sides span,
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

    /* Names have no dots to shrink to: the project keeps room for them. */
    nav.of-project {
      width: min(280px, 45cqi);
    }

    nav.of-map .sides {
      flex-direction: column;
      margin: 0 6px 8px;
      border-radius: 18px;
    }

    nav.of-map .sides button {
      flex: none;
      padding: 0;
    }

    .count {
      padding: 0;
      text-align: center;
    }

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
    font-size: 14px;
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

  @media (max-width: 799px) {
    .views button {
      padding: 0 8px;
    }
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
    height: 30px;
    padding: 0 12px;
  }

  .shortcuts h2 {
    padding: 0;
  }

  .shortcuts {
    box-sizing: border-box;
    /* With the Vim keys it is taller than a small window: it scrolls. */
    max-height: 90vh;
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
