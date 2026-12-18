import { execFileSync, spawnSync } from "node:child_process";
import { mkdir, readFile, symlink, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { afterEach, expect, it } from "vitest";
import { resolveConfig } from "../src/config/config.js";
import { groupChanges } from "../src/grouper.js";
import { createGitRepository } from "./helpers/git.js";

const cleanups: (() => Promise<void>)[] = [];
afterEach(async () => {
  await Promise.all(cleanups.splice(0).map((fn) => fn()));
});
async function setup() {
  const repo = await createGitRepository();
  cleanups.push(repo.cleanup);
  return repo.path;
}
function git(root: string, ...args: string[]) {
  return execFileSync("git", ["-C", root, ...args], { encoding: "utf8" });
}
function cli(root: string, ...args: string[]) {
  return spawnSync(
    process.execPath,
    ["--import", import.meta.resolve("tsx"), resolve("src/index.ts"), ...args],
    { cwd: root, encoding: "utf8" },
  );
}

it("checks projects and changes while preserving manual index edits", async () => {
  const root = await setup();
  await mkdir(join(root, "apps", "api"), { recursive: true });
  await mkdir(join(root, "ignored"), { recursive: true });
  await writeFile(join(root, ".gitignore"), "ignored/\n");
  await writeFile(join(root, "apps", "api", "package.json"), "{}");
  await writeFile(join(root, "ignored", "package.json"), "{}");
  expect(cli(root, "init").status).toBe(0);
  const indexFile = join(root, ".bitcommit", "index.json");
  const index = JSON.parse(await readFile(indexFile, "utf8"));
  index.projects[0].scope = "custom";
  await writeFile(indexFile, JSON.stringify(index));
  await writeFile(join(root, "apps", "api", "file.ts"), "new");
  await writeFile(join(root, "apps", "api", "untracked.ts"), "new");
  git(root, "add", "apps/api/file.ts");
  const result = cli(root, "check", "--json");
  expect(result.status).toBe(0);
  const data = JSON.parse(result.stdout).data;
  expect(data.grouping).toBe("monorepo");
  expect(data.projects).toHaveLength(1);
  expect(data.projects[0].scope).toBe("custom");
  expect(
    data.changes.find(
      (item: { path: string }) => item.path === "apps/api/file.ts",
    ).indexStatus,
  ).toBe("A");
  expect(cli(root, "check").stdout).toContain("[U] apps/api/untracked.ts");
  const text = cli(root, "check").stdout;
  expect(text).toContain("[A] apps/api/file.ts (staged)");
  expect(text).toContain("Legend:\n  A – Added\n  U – Untracked");
  expect(text).not.toContain("  M – Modified");
  expect(
    data.changes.find(
      (item: { path: string }) => item.path === "apps/api/untracked.ts",
    ).indexStatus,
  ).toBe("?");
  expect(cli(join(root, "apps"), "check", "--json").status).toBe(0);
});

it.each([
  ["atomic", "One commit per file"],
  ["monorepo", "One commit per detected project"],
  ["single", "All selected changes in one commit"],
])("reports the configured %s grouping", async (grouping, description) => {
  const root = await setup();
  await writeFile(join(root, "package.json"), "{}");
  expect(cli(root, "init").status).toBe(0);
  await writeFile(
    join(root, ".bitcommit", "config.toml"),
    `grouping = "${grouping}"\n`,
  );
  const result = cli(root, "check");
  expect(result.status).toBe(0);
  expect(result.stdout).toContain(`Grouping: ${grouping}`);
  expect(result.stdout).toContain(description);
});

it("groups changes deterministically with lockfiles, i18n and optional tests", () => {
  const config = resolveConfig("[atomic]\ngroup_tests = true", {});
  const index = {
    schemaVersion: 1 as const,
    updatedAt: new Date().toISOString(),
    projects: [
      {
        path: "apps/api",
        markers: ["package.json"],
        inferredScope: "api",
        scope: null,
        excluded: false,
      },
    ],
  };
  const files = [
    "apps/api/package.json",
    "apps/api/package-lock.json",
    "apps/api/locales/en/auth.json",
    "apps/api/locales/ru/auth.json",
    "apps/api/foo.ts",
    "apps/api/foo.test.ts",
    "README.md",
  ];
  const groups = groupChanges(files, "atomic", index, config);
  expect(groups.map((group) => group.files)).toEqual([
    ["README.md"],
    ["apps/api/foo.test.ts", "apps/api/foo.ts"],
    ["apps/api/locales/en/auth.json", "apps/api/locales/ru/auth.json"],
    ["apps/api/package-lock.json", "apps/api/package.json"],
  ]);
  expect(groupChanges(files, "single", index, config)).toHaveLength(1);
  expect(groupChanges(files, "monorepo", index, config)).toHaveLength(2);
});

it("adds exact local exclusions idempotently and rejects tracked files atomically", async () => {
  const root = await setup();
  await writeFile(join(root, "#name[1].txt"), "local");
  await writeFile(join(root, "tracked"), "tracked");
  git(root, "add", "tracked");
  const first = cli(root, "exclude", "#name[1].txt", "--json");
  expect(first.status).toBe(0);
  expect(JSON.parse(first.stdout).data.added).toEqual(["#name[1].txt"]);
  expect(git(root, "check-ignore", "--", "#name[1].txt")).toContain(
    "#name[1].txt",
  );
  const second = cli(root, "exclude", "#name[1].txt", "--json");
  expect(JSON.parse(second.stdout).data.alreadyPresent).toEqual([
    "#name[1].txt",
  ]);
  await writeFile(join(root, "untracked"), "new");
  const file = join(root, ".git", "info", "exclude");
  const before = await readFile(file, "utf8");
  const reject = cli(root, "exclude", "untracked", "tracked", "--json");
  expect(JSON.parse(reject.stdout).error.code).toBe("TRACKED_PATH");
  expect(await readFile(file, "utf8")).toBe(before);
});

it("removes exact local exclusion rules without changing unrelated rules", async () => {
  const root = await setup();
  await writeFile(join(root, "first.txt"), "first");
  await writeFile(join(root, "second.txt"), "second");
  expect(cli(root, "exclude", "first.txt", "second.txt").status).toBe(0);
  const excludeFile = join(root, ".git", "info", "exclude");
  const before = await readFile(excludeFile, "utf8");
  const included = cli(root, "include", "first.txt", "--json");
  expect(included.status).toBe(0);
  expect(JSON.parse(included.stdout).data.removed).toEqual(["first.txt"]);
  expect(JSON.parse(included.stdout).data.staged).toEqual(["first.txt"]);
  expect(await readFile(excludeFile, "utf8")).toBe(
    before.replace("/first.txt\n", ""),
  );
  expect(cli(root, "include", "first.txt", "--json").stdout).toContain(
    '"notFound":["first.txt"]',
  );
  expect(
    spawnSync("git", ["-C", root, "check-ignore", "--", "first.txt"]).status,
  ).toBe(1);
  expect(git(root, "check-ignore", "second.txt")).toContain("second.txt");
});

it("force stages a file ignored by another rule", async () => {
  const root = await setup();
  await writeFile(join(root, "file.txt"), "file");
  expect(cli(root, "exclude", "file.txt").status).toBe(0);
  await writeFile(join(root, ".gitignore"), "*.txt\n");
  const result = JSON.parse(cli(root, "include", "file.txt", "--json").stdout);
  expect(result.data.staged).toEqual(["file.txt"]);
  expect(git(root, "ls-files", "--", "file.txt").trim()).toBe("file.txt");
});

it("force stages an explicitly selected file inside an ignored directory", async () => {
  const root = await setup();
  await mkdir(join(root, ".depagent"));
  await writeFile(join(root, ".depagent", ".gitignore"), "*\n");
  await writeFile(join(root, ".depagent", "config.toml"), "key = 1\n");
  await writeFile(join(root, ".depagent", "secret.txt"), "secret");
  const before = await readFile(join(root, ".depagent", ".gitignore"), "utf8");
  const result = cli(root, "include", ".depagent/config.toml", "--json");
  expect(result.status).toBe(0);
  expect(JSON.parse(result.stdout).data.staged).toEqual([
    ".depagent/config.toml",
  ]);
  expect(git(root, "diff", "--cached", "--name-only")).toContain(
    ".depagent/config.toml",
  );
  expect(git(root, "ls-files")).not.toContain("secret.txt");
  expect(await readFile(join(root, ".depagent", ".gitignore"), "utf8")).toBe(
    before,
  );
  expect(cli(root, "include", ".depagent", "--json").status).toBe(1);
});

it("does not restage an already tracked file", async () => {
  const root = await setup();
  await writeFile(join(root, "file.txt"), "first");
  git(root, "add", "file.txt");
  await writeFile(join(root, "file.txt"), "second");
  const result = JSON.parse(cli(root, "include", "file.txt", "--json").stdout);
  expect(result.data.staged).toEqual([]);
  expect(git(root, "show", ":file.txt")).toBe("first");
});

it("rejects exclusion paths through symlinks", async () => {
  const root = await setup();
  await writeFile(join(root, "target"), "content");
  await symlink("target", join(root, "link"));
  const result = cli(root, "exclude", "link", "--json");
  expect(result.status).toBe(1);
  expect(JSON.parse(result.stdout).error.code).toBe("INVALID_PATH");
});

it("rejects tracked descendants and existing exclusion locks", async () => {
  const root = await setup();
  await mkdir(join(root, "docs"));
  await writeFile(join(root, "docs", "tracked"), "tracked");
  await writeFile(join(root, "local"), "local");
  git(root, "add", "docs/tracked");
  expect(
    JSON.parse(cli(root, "exclude", "docs", "--json").stdout).error.code,
  ).toBe("TRACKED_PATH");
  const lock = join(root, ".git", "info", "exclude.bitcommit.lock");
  await writeFile(lock, "other process");
  expect(cli(root, "exclude", "local", "--json").status).toBe(1);
  expect(await readFile(lock, "utf8")).toBe("other process");
});

it("reports higher-precedence negation and honors shared worktree exclusions", async () => {
  const root = await setup();
  await writeFile(join(root, ".gitignore"), "!local\n");
  await writeFile(join(root, "local"), "local");
  const result = JSON.parse(cli(root, "exclude", "local", "--json").stdout);
  expect(result.ok).toBe(true);
  expect(result.warnings[0].code).toBe("EXCLUDE_INEFFECTIVE");
  git(root, "commit", "--allow-empty", "-m", "Initial");
  const parent = await setup();
  const worktree = join(parent, "worktree");
  git(root, "worktree", "add", "-b", "linked", worktree);
  await writeFile(join(worktree, "other"), "local");
  const linked = JSON.parse(cli(worktree, "exclude", "other", "--json").stdout);
  expect(linked.ok).toBe(true);
  expect(linked.data.excludeFile).toBe(join(root, ".git", "info", "exclude"));
});

it("discovers tracked ignored manifests and respects nested ignore and exclusions", async () => {
  const root = await setup();
  await mkdir(join(root, "apps", "tracked"), { recursive: true });
  await mkdir(join(root, "apps", "ignored"), { recursive: true });
  await writeFile(join(root, "apps", "tracked", "package.json"), "{}");
  git(root, "add", "apps/tracked/package.json");
  await writeFile(join(root, ".gitignore"), "apps/tracked/\napps/ignored/\n");
  await writeFile(join(root, "apps", "ignored", "package.json"), "{}");
  expect(cli(root, "init").status).toBe(0);
  const data = JSON.parse(cli(root, "check", "--json").stdout).data;
  expect(data.projects.map((p: { path: string }) => p.path)).toEqual([
    "apps/tracked",
  ]);
});

it("keeps i18n namespaces separate and honors planning exclusions", () => {
  const config = resolveConfig('[ignore]\nexclude_paths = ["secret/**"]', {});
  const index = {
    schemaVersion: 1 as const,
    updatedAt: new Date().toISOString(),
    projects: [],
  };
  const files = [
    "locales/en/auth.json",
    "locales/ru/auth.json",
    "locales/en/billing.json",
    "locales/ru/billing.json",
    "secret/file",
    "en.lproj/Localizable.strings",
    "ru.lproj/Localizable.strings",
  ];
  const groups = groupChanges(files, "atomic", index, config);
  expect(groups).toHaveLength(3);
  expect(groups.every((group) => group.files.length === 2)).toBe(true);
});

it("excludes configured file and directory masks from BitCommit grouping", () => {
  const config = resolveConfig(
    '[ignore]\nexclude_paths = ["_*", "apps/private", "generated/**"]',
    {},
  );
  const index = {
    schemaVersion: 1 as const,
    updatedAt: new Date().toISOString(),
    projects: [],
  };
  const files = [
    "_arc.sh",
    "src/_local.ts",
    "_arc/file.zip",
    "apps/private/file.ts",
    "generated/file.ts",
    "src/keep.ts",
  ];
  expect(groupChanges(files, "single", index, config)[0].files).toEqual([
    "src/keep.ts",
  ]);
});
