/**
 * What is being read: the project, the open file, what was reviewed and ignored. The page draws it
 * and forwards what the person does; the focus and what is only of the screen stay there.
 */
import { blockKeys } from "./blocks.ts";
import { readDiff } from "./diff.ts";
import type { Kept } from "./FileView.svelte";
import { showsByItself, sortByPath, type ChangedFile } from "./files.ts";
import { ignore, loadIgnored, reopened, seenState, splitIgnored, stopIgnoring, type State } from "./ignore.ts";
import { migrateMarks, saveBlockMark, saveMark, type Marks } from "./marks.ts";
import { openInstead } from "./open.ts";
import { orderByMap, readPlan } from "./plan.ts";
import { forget, loadRecent, remember, type Recent } from "./recent.ts";
import type { Entry } from "./tree.ts";
import { watch } from "./watch.ts";

export type Repository = {
  root: string;
  branch: string;
  main: string;
  files: ChangedFile[];
  plan: string | null;
  plan_unreadable: boolean;
  state: State;
};

export type Side = "map" | "project";

export type Reading = {
  repository?: Repository;
  selected?: ChangedFile | "plan";
  /** What the column beside the code lists. */
  side: Side;
  /** What the project view has read from disk, by folder: "" is the root, the others end in "/". */
  folders: Map<string, Entry[]>;
  /** Where the open file was, to go back there once it is read again. */
  kept?: Kept;
  marks: Marks;
  /** What the person asked to leave out of this repository's list. */
  ignored: string[];
  recent: Recent[];
  busy: boolean;
  /** The repository is no longer what is on screen. */
  stale: boolean;
  /** Why the last refresh failed. */
  failed: string;
  /** The file that was open, when a refresh found it with no changes. */
  gone: string;
  /** Why the last folder did not open. */
  error: string;
};

/** What comes from outside: the repository, the storage, the clock and the screen. */
export type Outside = {
  open: (folder: string) => Promise<Repository>;
  state: (folder: string) => Promise<State>;
  /** A file as it is on disk; `null` for a binary one. */
  read: (folder: string, path: string) => Promise<string | null>;
  list: (folder: string, path: string) => Promise<Entry[]>;
  minimised: () => Promise<boolean>;
  store: Pick<Storage, "getItem" | "setItem">;
  now: () => number;
  /** Where the person is in the open file. */
  position: () => Kept | undefined;
  changed: (reading: Reading) => void;
};

export const planOf = (repository?: Repository) =>
  repository &&
  (repository.plan_unreadable
    ? { problem: ".crivo/revisao.md could not be read." }
    : readPlan(repository.plan, repository.branch));

/** The list as it shows: without the ignored files, in the order of the Diff map. */
export function listOf(repository: Repository | undefined, ignored: string[]) {
  const read = planOf(repository);
  const plan = read && "sections" in read ? read : undefined;
  const split = splitIgnored(repository?.files ?? [], ignored);
  return { plan, split, listed: orderByMap(split.shown, plan?.entries ?? []) };
}

export function projectReading(outside: Outside) {
  let reading: Reading = {
    side: "map",
    folders: new Map(),
    marks: {},
    ignored: [],
    recent: loadRecent(outside.store),
    busy: false,
    stale: false,
    failed: "",
    gone: "",
    error: "",
  };
  let stopWatching: (() => void) | undefined;
  let codeShown = true;

  function set(patch: Partial<Reading>) {
    reading = { ...reading, ...patch };
    outside.changed(reading);
  }

  const list = () => listOf(reading.repository, reading.ignored);
  const first = () => (list().plan ? "plan" : list().listed[0]?.file);

  /** Both seen with the rules as they are now: what is ignored changes without a word. */
  async function differs(opened: Repository) {
    const found = await outside.state(opened.root);
    const seen = (state: State) => seenState(state, reading.ignored);
    return seen(found) !== seen(opened.state);
  }

  /** Takes what was just read, and watches for it to change. */
  function take(opened: Repository) {
    const files = sortByPath(opened.files).map((file) => ({
      ...file,
      blocks: file.diff ? blockKeys(readDiff(file.diff.old, file.diff.patch), file.version) : [],
    }));
    set({
      repository: { ...opened, files },
      recent: remember(outside.store, { root: opened.root, branch: opened.branch, at: outside.now() }),
      marks: migrateMarks(outside.store, opened.root, opened.branch, files),
      ignored: loadIgnored(outside.store, opened.root),
      stale: false,
      failed: "",
    });
    stopWatching?.();
    stopWatching = watch({
      baseline: "as opened",
      state: async () => ((await differs(opened)) ? "changed" : "as opened"),
      paused: outside.minimised,
      // With nothing being read, the first changes come in without asking.
      changed: () =>
        showsByItself(list().split.shown.length, reading.selected) && !reading.busy
          ? refresh(true)
          : set({ stale: true }),
    });
  }

  /** Reads one folder of the project view as it is now; one that cannot be read is forgotten. */
  async function listFolder(path: string) {
    const root = reading.repository?.root;
    if (!root) return;
    const entries = await outside.list(root, path).catch(() => undefined);
    // Another project may be open by now.
    if (reading.repository?.root !== root) return;
    const folders = new Map(reading.folders);
    if (entries) folders.set(path, entries);
    else folders.delete(path);
    set({ folders });
  }

  /** The root, and again each folder already read. */
  const listFolders = () => Promise.all([...new Set(["", ...reading.folders.keys()])].map(listFolder));

  /** Opens the folder `pick` gives in the place of what is open; `mayReplace` can say no. */
  async function open(pick: () => Promise<string | null>, mayReplace: (opened: Repository) => boolean | Promise<boolean>) {
    if (reading.busy) return;
    set({ busy: true });
    try {
      const folder = await pick();
      if (folder === null) return;
      set({ error: "" });
      const error = await openInstead(
        () => outside.open(folder),
        mayReplace,
        (opened) => {
          chosen++;
          if (opened.root !== reading.repository?.root) set({ folders: new Map() });
          set({ selected: undefined, kept: undefined, gone: "" });
          take(opened);
          set({ selected: first(), side: list().listed.length ? "map" : "project" });
        },
      );
      set({ error });
      await listFolders();
    } catch (reason) {
      set({ error: String(reason) });
    } finally {
      set({ busy: false });
    }
  }

  /** A file that is not in the diff, only to read. */
  async function unchanged(path: string): Promise<ChangedFile> {
    let text: string | null = null;
    let unreadable = false;
    try {
      text = await outside.read(reading.repository!.root, path);
    } catch {
      unreadable = true;
    }
    const diff = text === null ? null : { old: text, patch: "" };
    return { path, status: "unchanged", old_path: null, diff, unreadable, untracked: false, folders: [], version: "" };
  }

  /** `unasked`: nobody pressed "Refresh", so nothing being read may change. */
  async function refresh(unasked = false) {
    set({ busy: true, failed: "" });
    try {
      const before = reading.repository!;
      const opened = await outside.open(before.root);
      const { selected } = reading;
      // Only reading it tells whether the Plan is another, or whether another branch took it away.
      const rewritten = opened.plan !== before.plan || opened.branch !== before.branch;
      if (unasked && !showsByItself(list().split.shown.length, selected, rewritten)) {
        set({ stale: true });
        return;
      }
      const had = list().listed.length;
      // Taken now, not when the button was pressed: the reading went on meanwhile.
      const position = outside.position();
      const wasPlan = selected === "plan";
      const path = selected && selected !== "plan" ? selected.path : reading.gone;
      // A search result outside the diff is read again, as it is now.
      const outsideDiff = selected && selected !== "plan" && selected.status === "unchanged" ? selected : undefined;
      take(opened);
      // Under the same name, or else the file it was renamed to.
      const same = reopened(list().split, path);
      const gone = !wasPlan && path && !same ? path : "";
      set({
        gone,
        kept: same && position && { ...position, path: same.path },
        selected: wasPlan && list().plan ? "plan" : gone ? undefined : (same ?? first()),
      });
      // The first changes: they are what there is to read.
      if (!had && (!selected || selected === "plan") && list().listed.length) set({ side: "map" });
      if (outsideDiff && !same) {
        const file = await unchanged(outsideDiff.path);
        set({ selected: file, gone: "", kept: position && { ...position, path: outsideDiff.path } });
      }
      await listFolders();
    } catch (reason) {
      // Also after a refresh nobody asked for: the button stays, to try again.
      set({ stale: true, failed: String(reason) });
    } finally {
      set({ busy: false });
    }
  }

  /**
   * Whether the code is on screen. Coming back to it, nothing was being read: changes come in.
   * `true` if it read again, which draws the code anew.
   */
  async function showCode(shown: boolean) {
    const back = shown && !codeShown;
    codeShown = shown;
    const before = reading.repository;
    if (!back || !before) return false;
    const changed = await differs(before).catch(() => false);
    if (!changed || !codeShown || reading.repository !== before || reading.busy) return false;
    await refresh();
    return true;
  }

  /** Close project; `mayEnd` can say no. `true` if it closed. */
  async function close(mayEnd: () => Promise<boolean>) {
    if (reading.busy) return false;
    set({ busy: true });
    try {
      if (!(await mayEnd())) return false;
      stopWatching?.();
      chosen++;
      set({
        repository: undefined,
        selected: undefined,
        side: "map",
        folders: new Map(),
        kept: undefined,
        marks: {},
        ignored: [],
        stale: false,
        failed: "",
        gone: "",
        error: "",
      });
      return true;
    } finally {
      set({ busy: false });
    }
  }

  /** Counts each choice, so that a file still being read never replaces a later one. */
  let chosen = 0;

  function choose(next: ChangedFile | "plan") {
    chosen++;
    set({ selected: next, kept: undefined, gone: "", error: "" });
  }

  /** A file by its path: its diff if it changed, or else only to read. */
  async function openPath(path: string) {
    const mine = ++chosen;
    const { selected, repository } = reading;
    const open = selected && selected !== "plan" && selected.path === path ? selected : undefined;
    const file = repository!.files.find((file) => file.path === path) ?? open ?? (await unchanged(path));
    if (mine === chosen && file !== reading.selected) choose(file);
  }

  function mark(file: ChangedFile, reviewed: boolean) {
    const { root, branch } = reading.repository!;
    set({ marks: saveMark(outside.store, root, branch, file, reviewed) });
  }

  function markBlock(file: ChangedFile, index: number, reviewed: boolean) {
    const { root, branch } = reading.repository!;
    set({ marks: saveBlockMark(outside.store, root, branch, file, index, reviewed) });
  }

  /** Leaves a file or a folder out of the list; if the open file goes with it, another takes its place. */
  function ignoreRule(rule: string) {
    set({ ignored: ignore(outside.store, reading.repository!.root, rule) });
    if (list().split.hidden.some(({ file }) => file === reading.selected)) set({ selected: first(), kept: undefined });
  }

  return {
    get now() {
      return reading;
    },
    choose,
    openPath,
    /** Showing the project reads it again: not everything new on disk asks for a "Refresh". */
    showSide: async (side: Side) => {
      set({ side });
      if (side === "project") await listFolders();
    },
    listFolder,
    mark,
    markBlock,
    ignore: ignoreRule,
    stopIgnoring: (rules: string[]) => set({ ignored: stopIgnoring(outside.store, reading.repository!.root, rules) }),
    open,
    refresh,
    showCode,
    close,
    unchanged,
    forget: (root: string) => set({ recent: forget(outside.store, root) }),
  };
}
