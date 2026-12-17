import { execFileSync, spawnSync } from "node:child_process";
import { mkdir, readFile, symlink, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { afterEach, expect, it } from "vitest";
import { createGitRepository } from "./helpers/git.js";

const cli = resolve("src/index.ts");
const cleanups: (() => Promise<void>)[] = [];
afterEach(async () => {
  await Promise.all(cleanups.splice(0).map((cleanup) => cleanup()));
});
async function setup() {
  const repo = await createGitRepository();
  cleanups.push(repo.cleanup);
  return repo.path;
}
function run(cwd: string, ...args: string[]) {
  return spawnSync(
    process.execPath,
    ["--import", import.meta.resolve("tsx"), cli, "init", ...args],
    { cwd, encoding: "utf8" },
  );
}

it("initializes from a subdirectory and discovers Git-visible projects", async () => {
  const root = await setup();
  await mkdir(join(root, "apps", "api"), { recursive: true });
  await mkdir(join(root, "vendor", "sample"), { recursive: true });
  await writeFile(join(root, "package.json"), "{}");
  await writeFile(join(root, "apps", "api", "package.json"), "{}");
  await writeFile(join(root, "vendor", "sample", "package.json"), "{}");
  const result = run(join(root, "apps"), "--json");
  expect(result.status).toBe(0);
  expect(JSON.parse(result.stdout).data.projectCount).toBe(2);
  expect(await readFile(join(root, ".bitcommit", ".gitignore"), "utf8")).toBe(
    "*\n",
  );
  const index = JSON.parse(
    await readFile(join(root, ".bitcommit", "index.json"), "utf8"),
  );
  expect(index.projects.map((p: { path: string }) => p.path)).toEqual([
    ".",
    "apps/api",
  ]);
  const again = run(root);
  expect(again.stdout).toContain("already initialized");
});

it("repairs examples without replacing user settings or scopes", async () => {
  const root = await setup();
  await writeFile(join(root, "package.json"), "{}");
  expect(run(root).status).toBe(0);
  const configPath = join(root, ".bitcommit", "config.toml");
  const original = 'lang = "ru"\n';
  await writeFile(configPath, original);
  const indexPath = join(root, ".bitcommit", "index.json");
  const index = JSON.parse(await readFile(indexPath, "utf8"));
  index.projects[0].scope = "custom";
  await writeFile(indexPath, JSON.stringify(index));
  expect(run(root, "--force").stdout).toContain("Repaired");
  expect((await readFile(configPath, "utf8")).startsWith(original)).toBe(true);
  expect(JSON.parse(await readFile(indexPath, "utf8")).projects[0].scope).toBe(
    "custom",
  );
  expect(run(root, "--force").stdout).toContain("already initialized");
});

it("rejects malformed configuration without leaking its contents", async () => {
  const root = await setup();
  expect(run(root).status).toBe(0);
  const invalid = 'api_key = "private-token"\n[broken';
  await writeFile(join(root, ".bitcommit", "config.toml"), invalid);
  const result = run(root, "--force", "--json");
  expect(result.status).toBe(1);
  expect(result.stdout).not.toContain("private-token");
  expect(JSON.parse(result.stdout).error.code).toBe("CONFIG_INVALID");
  expect(await readFile(join(root, ".bitcommit", "config.toml"), "utf8")).toBe(
    invalid,
  );
});

it("refuses a symlinked workspace", async () => {
  const root = await setup();
  const other = await setup();
  await symlink(other, join(root, ".bitcommit"));
  const result = run(root, "--json");
  expect(result.status).toBe(1);
  expect(JSON.parse(result.stdout).error.code).toBe("UNSAFE_STATE");
});

it("rejects a directory in place of a state file", async () => {
  const root = await setup();
  await mkdir(join(root, ".bitcommit", "config.toml"), { recursive: true });
  const result = run(root, "--json");
  expect(result.status).toBe(1);
  expect(JSON.parse(result.stdout).error.code).toBe("UNSAFE_STATE");
});

it("initializes a linked worktree", async () => {
  const root = await setup();
  execFileSync("git", [
    "-C",
    root,
    "commit",
    "--allow-empty",
    "-qm",
    "Initial",
  ]);
  const parent = await setup();
  const worktree = join(parent, "worktree");
  execFileSync("git", [
    "-C",
    root,
    "worktree",
    "add",
    "-qb",
    "linked",
    worktree,
  ]);
  expect(run(worktree).status).toBe(0);
  expect(
    await readFile(join(worktree, ".bitcommit", ".gitignore"), "utf8"),
  ).toBe("*\n");
});
