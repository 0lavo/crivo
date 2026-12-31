import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { ignore } from "../src/ignore.ts";
import { reviewState } from "../src/marks.ts";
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

const entry = (name: string, folder = false) => ({ name, folder, gitignored: false, outside: false });

/** A project read from `disk`, with storage in memory and nothing on screen. */
function reading() {
  const disk = {
    repository: repository(),
    state: { tracked: "as read", untracked: [] },
    folders: { "": [entry("src", true)], "src/": [entry("a.ts")] } as Record<string, ReturnType<typeof entry>[]>,
  };
  const held = new Map<string, string>();
  const outside: Outside = {
    open: async (folder) => {
      if (folder !== disk.repository.root) throw "not a Git repository";
      return structuredClone(disk.repository);
    },
    state: async () => disk.state,
    read: async () => "as it is\n",
    list: async (_, path) => {
      if (!disk.folders[path]) throw "no such folder";
      return structuredClone(disk.folders[path]);
    },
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
  world.project.choose(chosen ?? (await world.project.unchanged(path)));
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
  project.choose("plan");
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
  project.mark(project.now.repository!.files[1], true);
  project.ignore("x");
  // The open file loses its changes, and then the folder is no longer one Git knows.
  disk.repository = repository([file("b.ts")]);
  await project.refresh();
  disk.repository = repository([], { root: "C:/moved" });
  await project.refresh();
  assert.equal(project.now.gone, "a.ts");
  assert.equal(project.now.failed, "not a Git repository");

  assert.equal(await project.close(async () => true), true);
  disk.state = { tracked: "written again", untracked: [] };
  await pass(t, 6);

  const { recent, ...left } = project.now;
  assert.deepEqual(JSON.parse(JSON.stringify(left)), {
    side: "map",
    folders: {},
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

const changed = (path: string) =>
  file(path, { diff: { old: "one\ntwo\n", patch: "@@ -1,2 +1,2 @@\n one\n-two\n+TWO\n" } });

test("marks saved before the module are still Reviewed, by block and by version", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const world = reading();
  world.disk.repository = repository([changed("a.ts"), file("b.bin", { version: "7" })]);
  // As the page saved them, key and all.
  world.outside.store.setItem(
    'reviewed:["C:/work","feat/x"]',
    '{"a.ts":{"blocks":["2enejh4ie4a:0/1@19u8hye7yac"],"whole":true},"b.bin":"7"}',
  );

  await world.open();

  const { marks, repository: read } = world.project.now;
  assert.deepEqual(read!.files.map((one) => reviewState(marks, one)), ["reviewed", "reviewed"]);
});

test("what is marked is kept for that folder and branch", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const world = reading();
  world.disk.repository = repository([changed("a.ts"), changed("b.ts")]);
  await world.open();
  const [a, b] = world.project.now.repository!.files;

  world.project.mark(a, true);
  world.project.markBlock(b, 0, true);
  const states = () => world.project.now.repository!.files.map((one) => reviewState(world.project.now.marks, one));
  assert.deepEqual(states(), ["reviewed", "reviewed"]);

  await world.project.close(async () => true);
  await world.open();
  assert.deepEqual(states(), ["reviewed", "reviewed"]);

  world.disk.repository = { ...world.disk.repository, branch: "feat/y" };
  await world.project.refresh();
  assert.deepEqual(states(), ["pending", "pending"]);
});

test("ignoring the open file, or its folder, moves to another file", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const world = reading();
  const untracked = (path: string) => file(path, { untracked: true, folders: ["n/"] });
  world.disk.repository = repository([file("a.ts"), untracked("n/one.ts"), untracked("z.ts")]);
  await world.open();
  const [, one, z] = world.project.now.repository!.files;

  world.project.choose(one);
  world.project.ignore("n/");
  assert.equal(openPath(world.project.now), "a.ts");

  world.project.choose(z);
  world.project.ignore("z.ts");
  assert.equal(openPath(world.project.now), "a.ts");
  assert.deepEqual(world.project.now.ignored, ["n/", "z.ts"]);

  world.project.stopIgnoring(["n/"]);
  assert.deepEqual(world.project.now.ignored, ["z.ts"]);
});

test("ignoring another file leaves the open one", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const world = reading();
  world.disk.repository = repository([file("a.ts"), file("b.ts"), file("z.ts", { untracked: true })]);
  await world.open();
  world.project.choose(world.project.now.repository!.files[1]);

  world.project.ignore("z.ts");

  assert.equal(openPath(world.project.now), "b.ts");
});

test("coming back to the code brings in what changed meanwhile, without waiting for the next check", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { project, disk, outside, open } = reading();
  const at = { path: "b.ts", opened: true, whole: true, text: "as it is" };
  outside.position = () => at;
  await open();
  project.choose(project.now.repository!.files[1]!);
  await project.showCode(false);

  disk.repository = repository([file("a.ts"), file("b.ts", { version: "2" })]);
  disk.state = { tracked: "written again", untracked: [] };
  await project.showCode(true);

  assert.equal(openPath(project.now), "b.ts");
  assert.equal((project.now.selected as { version: string }).version, "2");
  assert.deepEqual(project.now.kept, at);
  assert.equal(project.now.stale, false);
});

test("a check that fails on the way back says nothing", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { project, outside, open } = reading();
  await open();
  await project.showCode(false);
  outside.state = async () => {
    throw "git is busy";
  };

  await project.showCode(true);

  assert.equal(project.now.stale, false);
  assert.equal(project.now.failed, "");
  assert.equal(openPath(project.now), "a.ts");
});

test("a project closed while it is checked on the way back stays closed", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { project, disk, open } = reading();
  await open();
  await project.showCode(false);
  disk.state = { tracked: "written again", untracked: [] };

  const back = project.showCode(true);
  await project.close(async () => true);
  await back;

  assert.equal(project.now.repository, undefined);
  assert.equal(project.now.failed, "");
});

test("coming back with nothing changed reads nothing again", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { project, open } = reading();
  await open();
  const read = project.now.repository;
  await project.showCode(false);

  await project.showCode(true);

  assert.equal(project.now.repository, read);
});

test("with the code already on screen, showing it again brings nothing in", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { project, disk, open } = reading();
  await open();
  const read = project.now.repository;
  disk.state = { tracked: "written again", untracked: [] };

  await project.showCode(true);

  assert.equal(project.now.repository, read);
});

test("a refresh that fails on the way back keeps the screen and says why", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { project, disk, outside, open } = reading();
  await open();
  const read = project.now;
  await project.showCode(false);
  disk.state = { tracked: "written again", untracked: [] };
  outside.open = async () => {
    throw "git is busy";
  };

  await project.showCode(true);

  assert.equal(project.now.repository, read.repository);
  assert.equal(project.now.selected, read.selected);
  assert.equal(project.now.stale, true);
  assert.equal(project.now.failed, "git is busy");
});

test("coming back says whether it read again, for the page to give the focus back", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { project, disk, open } = reading();
  await open();
  await project.showCode(false);
  assert.equal(await project.showCode(true), false);
  await project.showCode(false);
  disk.state = { tracked: "written again", untracked: [] };

  assert.equal(await project.showCode(true), true);
});

test("leaving the code again before the check ends reads nothing", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { project, disk, open } = reading();
  await open();
  const read = project.now.repository;
  await project.showCode(false);
  disk.state = { tracked: "written again", untracked: [] };

  const back = project.showCode(true);
  await project.showCode(false);
  await back;

  assert.equal(project.now.repository, read);
});

test("with changes the column opens on the Diff map, and with none on the project", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const changed = reading();
  await changed.open();
  assert.equal(changed.project.now.side, "map");

  const { project, disk, open } = reading();
  disk.repository = repository([]);
  await open();
  assert.equal(project.now.side, "project");

  disk.repository = repository([file("c.ts")]);
  disk.state = { tracked: "written again", untracked: [] };
  await pass(t, 6);
  assert.equal(project.now.side, "map");
});

test("a file of the project view opens its diff if it changed, or else only to read", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { project, open } = reading();
  await open();

  await project.openPath("b.ts");
  assert.equal(project.now.selected, project.now.repository!.files[1]);

  await project.openPath("quiet.ts");
  const read = project.now.selected as { path: string; status: string; diff: unknown };
  assert.equal(read.status, "unchanged");
  assert.deepEqual(read.diff, { old: "as it is\n", patch: "" });

  await project.openPath("quiet.ts");
  assert.equal(project.now.selected, read);
});

test("what is chosen while a file is being read is not replaced by it", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { project, open } = reading();
  await open();

  const reading_ = project.openPath("quiet.ts");
  project.choose(project.now.repository!.files[1]!);
  await reading_;

  assert.equal(openPath(project.now), "b.ts");
});

const planned = "---\nbranch: feat/x\n---\n## Request\nx\n## Plan\n1. x\n";

test("the first changes move the column to the Diff map also with the Plan open", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { project, disk, open } = reading();
  disk.repository = repository([], { plan: planned });
  await open();
  assert.equal(project.now.selected, "plan");

  disk.repository = repository([file("c.ts")], { plan: planned });
  disk.state = { tracked: "written again", untracked: [] };
  await pass(t, 6);

  assert.equal(project.now.side, "map");
});

test("a file still being read does not show in a project closed meanwhile", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { project, open } = reading();
  await open();

  const late = project.openPath("quiet.ts");
  await project.close(async () => true);
  await late;

  assert.equal(project.now.selected, undefined);
});

test("with a file of the project view open, the first changes wait for Refresh, which updates the tree", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { project, disk, open } = reading();
  disk.repository = repository([]);
  await open();
  await project.openPath("quiet.ts");
  const read = project.now.repository;

  disk.repository = repository([file("c.ts")]);
  disk.folders[""] = [entry("c.ts")];
  disk.state = { tracked: "written again", untracked: [] };
  await pass(t, 6);

  assert.equal(project.now.repository, read);
  assert.equal(project.now.stale, true);

  await project.refresh();

  assert.deepEqual(project.now.folders.get(""), [entry("c.ts")]);
  assert.equal(openPath(project.now), "quiet.ts");
});

test("a folder of the project is read when opened, and again when it is shown or refreshed", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { project, disk, open } = reading();
  const listed = () =>
    Object.fromEntries([...project.now.folders].map(([path, entries]) => [path, entries.map((e) => e.name)]));

  await open();
  assert.deepEqual(listed(), { "": ["src"] });
  await project.listFolder("src/");
  assert.deepEqual(listed(), { "": ["src"], "src/": ["a.ts"] });

  disk.folders["src/"].push(entry("new.ts"));
  await project.refresh();
  assert.deepEqual(listed(), { "": ["src"], "src/": ["a.ts", "new.ts"] });

  disk.folders[""] = [entry("empty", true)];
  delete disk.folders["src/"];
  await project.showSide("project");
  assert.deepEqual(listed(), { "": ["empty"], "src/": [] });

  // Made again, as a build remakes its folder: the tree may still have it open.
  disk.folders[""] = [entry("src", true)];
  disk.folders["src/"] = [entry("built.js")];
  await project.refresh();
  assert.deepEqual(listed(), { "": ["src"], "src/": ["built.js"] });

  await project.close(async () => true);
  assert.deepEqual(listed(), {});
});
