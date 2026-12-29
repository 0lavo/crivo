<script lang="ts">
  import { Channel, invoke } from "@tauri-apps/api/core";
  import { FitAddon } from "@xterm/addon-fit";
  import { Terminal, type ITheme } from "@xterm/xterm";
  import "@xterm/xterm/css/xterm.css";
  import { onMount } from "svelte";
  import type { Hook } from "./agents";
  import { loadAutoPlan } from "./autoplan";
  import { forCrivo } from "./keys";
  import { ignoreLinks } from "./links";
  import { busy as active } from "./idle";
  import { droppedText, findPaths } from "./paths";
  import type { Program } from "./terminals";

  type Props = {
    /** "main" is Claude Code itself, the one with hooks. */
    program: "main" | Program;
    /** Of its letters. */
    size: number;
    /** Its name in the sidebar, above it too. */
    title: string;
    folder: string;
    /** The changed files, whose names open them when clicked. */
    paths: string[];
    onopen: (path: string) => void;
    onrunning: (running: boolean) => void;
    /** The title its program gave the terminal. */
    ontitle?: (title: string) => void;
    /** A new `claude` is being started: what was known of the last one is gone. */
    onstart?: () => void;
    /** What the running one tells through its hooks. */
    onhook?: (hook: Hook) => void;
    /** What it is doing, in the header. */
    status: string;
    /** Takes the keyboard as soon as it is there. */
    focused?: boolean;
  };
  let { program, size, title, folder, paths, onopen, onrunning, onstart, onhook, ontitle, status, focused }: Props = $props();

  let box: HTMLElement;
  let terminal: Terminal | undefined;
  let fit: FitAddon | undefined;
  let ended = $state(false);
  let error = $state("");
  /** Which start the messages belong to: those of an earlier one are ignored. */
  let run = 0;
  let session: number | undefined;
  /** Typed, or answered by the terminal, before the session had its number. */
  let waiting = "";
  /** A line was sent to PowerShell and its prompt has not come back. */
  let sent = false;

  export function focus() {
    terminal?.focus();
  }

  /**
   * Pasted as Ctrl+V does it, and never sent. `false` if it could not be: a program that did not
   * ask for pasted text would take each new line as Enter.
   */
  export function paste(text: string) {
    if (session === undefined || !terminal?.modes.bracketedPasteMode) return false;
    terminal.paste(text);
    return true;
  }

  /** Files dropped on it: their paths, typed where the program's cursor is. */
  export function drop(paths: string[]) {
    if (session === undefined || !terminal) return;
    terminal.paste(droppedText(paths));
    terminal.focus();
  }

  /** Whether a shell has a command running: its own, such as `Start-Sleep`, or a program. */
  export async function busy() {
    if (session === undefined) return false;
    return sent || (await invoke<boolean>("terminal_busy", { id: session }));
  }

  function send(data: string) {
    if (program === "shell" && data.includes("\r")) sent = true;
    if (session === undefined) waiting += data;
    else invoke("terminal_write", { id: session, data });
  }

  async function start() {
    const mine = ++run;
    const term = terminal!;
    session = undefined;
    waiting = "";
    ended = false;
    sent = false;
    error = "";
    term.reset();
    const output = new Channel<ArrayBuffer>((bytes) => {
      // Told once it is parsed, not only when it arrives.
      if (mine === run) term.write(new Uint8Array(bytes), active);
    });
    const events = new Channel<Hook>((hook) => {
      if (mine === run) onhook?.(hook);
    });
    const end = new Channel<null>(() => {
      if (mine !== run) return;
      session = undefined;
      ended = true;
      onrunning(false);
    });
    onstart?.();
    onrunning(true);
    try {
      const size = { cols: term.cols, rows: term.rows };
      // Read here: a change of the setting counts from the next session.
      const autoPlan = loadAutoPlan(localStorage);
      const id = await invoke<number>("terminal_start", { program, folder, ...size, output, ended: end, events, autoPlan });
      if (mine !== run) return void invoke("terminal_stop", { id });
      if (ended) return;
      session = id;
      if (waiting) send(waiting);
      waiting = "";
      // The window may have changed while it started.
      invoke("terminal_resize", { id, cols: term.cols, rows: term.rows });
    } catch (reason) {
      if (mine !== run) return;
      error = String(reason);
      onrunning(false);
    }
  }

  /** The theme's colours, as the terminal wants them: not as CSS variables. */
  function colours(): ITheme {
    const probe = box.appendChild(document.createElement("span"));
    const of = (name: string) => {
      probe.style.color = `var(${name})`;
      return getComputedStyle(probe).color;
    };
    const theme = {
      background: of("--background"),
      foreground: of("--text"),
      cursor: of("--text"),
      cursorAccent: of("--background"),
      selectionBackground: of("--selected"),
    };
    probe.remove();
    return theme;
  }

  /** Whether the key is for the terminal; if not, the page or Crivo gets it. */
  function key(event: KeyboardEvent) {
    if (forCrivo(event)) return false;
    const letter = event.ctrlKey && !event.altKey ? event.key.toLowerCase() : "";
    // Left to the page, which pastes into the terminal.
    if (letter === "v") return false;
    // With text selected, Ctrl+C copies it, as in the Windows terminal.
    if (letter === "c" && terminal!.hasSelection()) {
      if (event.type === "keydown") setTimeout(() => terminal?.clearSelection());
      return false;
    }
    // A new line in an agent's box, where Enter sends.
    if (program !== "shell" && event.key === "Enter" && event.shiftKey && !event.ctrlKey && !event.altKey) {
      event.preventDefault();
      if (event.type === "keydown") send("\x1b\r");
      return false;
    }
    return true;
  }

  // The box keeps its size, so nothing else would fit the new letters to it.
  $effect(() => {
    const wanted = size;
    if (!terminal || terminal.options.fontSize === wanted) return;
    terminal.options.fontSize = wanted;
    // Hidden, it has no size to fit: it is fitted when shown.
    if (box.clientWidth) fit?.fit();
  });

  onMount(() => {
    let gone = false;
    let fitting: ReturnType<typeof setTimeout>;
    const stops: (() => void)[] = [];
    // The terminal measures its letters when it opens: the font has to be there.
    document.fonts.load('14px "IBM Plex Mono"').then(() => {
      if (gone) return;
      const term = new Terminal({
        fontFamily: '"IBM Plex Mono", monospace',
        fontSize: size,
        scrollback: 10000,
        // Claude Code picks colours for a dark screen: on the light theme some would vanish.
        minimumContrastRatio: 4.5,
        theme: colours(),
        windowsPty: { backend: "conpty" },
      });
      terminal = term;
      ignoreLinks(term);
      // PowerShell is back at its prompt (see `MARK_PROMPT`).
      if (program === "shell") term.parser.registerOscHandler(7771, () => ((sent = false), true));
      fit = new FitAddon();
      term.loadAddon(fit);
      term.open(box);
      fit.fit();
      term.onData(send);
      term.onTitleChange((title) => ontitle?.(title));
      term.onResize(({ cols, rows }) => {
        if (session !== undefined) invoke("terminal_resize", { id: session, cols, rows });
      });
      term.attachCustomKeyEventHandler(key);
      term.registerLinkProvider({
        provideLinks(y, links) {
          const line = term.buffer.active.getLine(y - 1)?.translateToString(true) ?? "";
          // ponytail: a character is taken for a column, which a wide one before the path shifts.
          links(
            findPaths(line, folder, paths).map(({ from, to, path }) => ({
              text: path,
              range: { start: { x: from + 1, y }, end: { x: to, y } },
              activate: () => onopen(path),
            })),
          );
        },
      });

      // Once the dragging pauses: each new size makes Claude Code draw its screen again.
      const sized = new ResizeObserver(() => {
        clearTimeout(fitting);
        // Hidden, it has no size to fit.
        fitting = setTimeout(() => box.clientWidth && fit?.fit(), 30);
      });
      sized.observe(box);
      const repaint = () => (term.options.theme = colours());
      const themed = new MutationObserver(repaint);
      themed.observe(document.documentElement, { attributeFilter: ["data-theme"] });
      const system = matchMedia("(prefers-color-scheme: dark)");
      system.addEventListener("change", repaint);
      if (focused) term.focus();
      stops.push(
        () => sized.disconnect(),
        () => themed.disconnect(),
        () => system.removeEventListener("change", repaint),
      );
      start();
    });
    return () => {
      gone = true;
      run++;
      clearTimeout(fitting);
      for (const stop of stops) stop();
      if (session !== undefined) invoke("terminal_stop", { id: session });
      terminal?.dispose();
      // Only for Claude Code: what is read while a part of the page goes is what it was before, and
      // writing the list of terminals from it would bring the closed one back.
      if (program === "main") onrunning(false);
    };
  });
</script>

<section aria-label={title}>
  <header><h2>{title}</h2><span>{status}</span></header>
  <!-- With nothing to show, the message goes to the top. -->
  <div class="screen" hidden={Boolean(error)}><div bind:this={box}></div></div>
  {#if error}
    <div class="over">
      <p role="alert">{error}</p>
      <button class="primary" onclick={start}>Try again</button>
    </div>
  {:else if ended}
    <div class="over">
      <p role="status">{title} has ended.</p>
      <button class="primary" onclick={start}>Start again</button>
    </div>
  {/if}
</section>

<style>
  section {
    display: flex;
    flex-direction: column;
    height: 100%;
    min-width: 0;
    min-height: 0;
  }

  header {
    display: flex;
    justify-content: space-between;
    gap: 16px;
    padding: 10px 12px 6px 24px;
    white-space: nowrap;
  }

  header span {
    flex-shrink: 0;
    overflow: hidden;
    color: var(--secondary);
    font-size: 13px;
    text-overflow: ellipsis;
  }

  h2 {
    margin: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    font-size: 14px;
    font-weight: normal;
  }

  .screen {
    flex: 1;
    min-height: 0;
    padding: 4px 4px 8px 24px;
  }

  .screen > div {
    height: 100%;
    overflow: hidden;
    /* `!==` shows as it is written. */
    font-variant-ligatures: none;
  }

  .over {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 16px;
    padding: 10px 24px;
  }

  .screen + .over {
    border-top: 1px solid var(--separator);
  }

  .screen[hidden] + .over {
    border-top: none;
  }

  p {
    margin: 0;
  }

  button {
    flex: none;
    height: 36px;
    padding: 0 14px;
  }
</style>
