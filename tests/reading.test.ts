import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { ignore } from "../src/ignore.ts";
import { projectReading, type Outside, type Repository } from "../src/reading.ts";

const file = (path: string, extra: Partial<Repository["files"][number]> = {}) => ({
  path,
  status: "changed",
  old_path: null,
  diff: null,
  unreadable: false,
  untracked: false,
  folders: [],
  version: "1",
  ...extra,
});
const repository = (files = [file("a.ts"), file("b.ts")], extra: Partial<Repository> = {}): Repository => ({
  root: "C:/work",
  branch: "feat/x",
  main: "main",
  files,
  plan: null,
  plan_unreadable: false,
  state: { tracked: "as read", untracked: [] },
  ...extra,
});

/** A project read from `disk`, with storage in memory and nothing on screen. */
function reading() {
  const disk = { repository: repository(), state: { tracked: "as read", untracked: [] } };
  const held = new Map<string, string>();
  const outside: Outside = {
    open: async (folder) => {
      if (folder !== disk.repository.root) throw "not a Git repository";
      return structuredClone(disk.repository);
    },
    state: async () => disk.state,
    read: async () => "as it is\n",
    minimised: async () => false,
    store: {
      getItem: (key) => held.get(key) ?? null,
      setItem: (key, value) => void held.set(key, value),
    },
    now: () => 1000,
    position: () => undefined,
    changed: () => {},
  };
  const project = projectReading(outside);
  const open = (folder = "C:/work") => project.open(async () => folder, () => true);
  return { project, disk, outside, open };
}

const openPath = ({ selected }: { selected?: { path: string } | "plan" }) =>
  selected === "plan" ? "plan" : selected?.path;

test("a folder that fails to open leaves the open project as it was", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { project, open } = reading();
  await open();
  const before = project.now;

  await open("C:/elsewhere");

  assert.equal(project.now.error, "not a Git repository");
  assert.equal(project.now.repository, before.repository);
  assert.equal(project.now.selected, before.selected);
  assert.equal(openPath(project.now), "a.ts");
  assert.equal(project.now.busy, false);
  assert.deepEqual(project.now.recent, [{ root: "C:/work", branch: "feat/x", at: 1000 }]);
});

/** Lets `seconds` go by, and what they started finish. */
async function pass(t: TestContext, seconds: number) {
  for (let second = 0; second < seconds; second++) {
    await new Promise(setImmediate);
    t.mock.timers.tick(1000);
    await new Promise(setImmediate);
  }
}

test("a refresh nobody asked for never changes what is being read", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { project, disk, open } = reading();
  await open();
  const read = project.now;

  disk.repository = repository([file("a.ts", { version: "2" }), file("c.ts")]);
  disk.state = { tracked: "written again", untracked: [] };
  await pass(t, 6);

  assert.equal(project.now.stale, true);
  assert.equal(project.now.repository, read.repository);
  assert.equal(project.now.selected, read.selected);
});

test("with nothing being read, what changes comes in by itself", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { project, disk, open } = reading();
  disk.repository = repository([]);
  await open();

  disk.repository = repository([file("c.ts")]);
  disk.state = { tracked: "written again", untracked: [] };
  await pass(t, 6);

  assert.equal(openPath(project.now), "c.ts");
  assert.equal(project.now.stale, false);
});

/** Opens, chooses `path`, lets the disk change and refreshes. */
async function refreshed(t: TestContext, path: string, after: Repository, ignored: string[] = []) {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const world = reading();
  // As "Ignore folder" saved it: opening reads the rules from the storage.
  for (const rule of ignored) ignore(world.outside.store, "C:/work", rule);
  world.disk.repository = repository([file("a.ts"), file("b.ts"), file("n/new.ts", { untracked: true, folders: ["n/"] })]);
  await world.open();
  const chosen = world.project.now.repository!.files.find((file) => file.path === path);
  world.project.set({ selected: chosen ?? (await world.project.unchanged(path)) });
  world.disk.repository = after;
  await world.project.refresh();
  return world.project.now;
}

test("after a refresh the open file stays open", async (t) => {
  const now = await refreshed(t, "b.ts", repository([file("a.ts"), file("b.ts", { version: "2" })]));
  assert.equal(openPath(now), "b.ts");
  assert.equal(now.gone, "");
});

test("after a refresh a renamed file stays open under its new name", async (t) => {
  const now = await refreshed(t, "b.ts", repository([file("a.ts"), file("moved.ts", { old_path: "b.ts" })]));
  assert.equal(openPath(now), "moved.ts");
});

test("after a refresh an ignored file stays open", async (t) => {
  const files = [file("a.ts"), file("n/new.ts", { untracked: true, folders: ["n/"] })];
  const now = await refreshed(t, "n/new.ts", repository(files), ["n/"]);
  assert.deepEqual(now.ignored, ["n/"]);
  assert.equal(openPath(now), "n/new.ts");
  assert.equal(now.gone, "");
});

test("after a refresh a file opened from a search stays open", async (t) => {
  const now = await refreshed(t, "other.ts", repository());
  assert.equal(openPath(now), "other.ts");
  assert.equal((now.selected as { status: string }).status, "unchanged");
  assert.equal(now.gone, "");
});

test("after a refresh a file with no changes any more is said to be gone", async (t) => {
  const now = await refreshed(t, "b.ts", repository([file("a.ts")]));
  assert.equal(now.selected, undefined);
  assert.equal(now.gone, "b.ts");
});

test("a refresh nobody asked for does not bring in another Plan", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { project, disk, open } = reading();
  disk.repository = repository([]);
  await open();
  project.set({ selected: "plan" });
  const read = project.now.repository;

  disk.repository = repository([], { plan: "---\nbranch: feat/x\n---\n## Request\nAnother.\n" });
  await project.refresh(true);

  assert.equal(project.now.repository, read);
  assert.equal(project.now.stale, true);
});

test("Close project leaves nothing of the project behind", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { project, disk, open } = reading();
  await open();
  project.set({ ignored: ["x"], marks: { "a.ts": "1" }, gone: "old.ts", failed: "why" });

  assert.equal(await project.close(async () => true), true);
  disk.state = { tracked: "written again", untracked: [] };
  await pass(t, 6);

  const { recent, ...left } = project.now;
  assert.deepEqual(JSON.parse(JSON.stringify(left)), {
    marks: {},
    ignored: [],
    busy: false,
    stale: false,
    failed: "",
    gone: "",
    error: "",
  });
  assert.equal(recent.length, 1);
});

test("saying no to Close project keeps it", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { project, open } = reading();
  await open();

  assert.equal(await project.close(async () => false), false);

  assert.equal(openPath(project.now), "a.ts");
  assert.equal(project.now.busy, false);
});
