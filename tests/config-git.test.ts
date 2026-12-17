import { execFileSync } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { afterEach, expect, it } from "vitest";
import { maskConfig, resolveConfig } from "../src/config/config.js";
import {
  GitPreflightError,
  parseStatus,
  preflight,
  status,
} from "../src/git/git.js";
import { createGitRepository } from "./helpers/git.js";

const cleanups: (() => Promise<void>)[] = [];
afterEach(async () => {
  await Promise.all(cleanups.splice(0).map((cleanup) => cleanup()));
});
async function setup() {
  const repo = await createGitRepository();
  cleanups.push(repo.cleanup);
  return repo.path;
}
function git(root: string, ...args: string[]) {
  return execFileSync("git", ["-C", root, ...args], { encoding: "utf8" });
}

it("resolves and masks settings in the documented order", () => {
  const toml = `lang = "de"\n[ai]\nprovider = "openai"\napi_key = "file-secret"\napi_key_env = "MY_KEY"\n`;
  const env = {
    BITCOMMIT_LANG: "fr",
    BITCOMMIT_API_KEY: "global-secret",
    MY_KEY: "named-secret",
    OPENAI_API_KEY: "provider-secret",
  };
  const config = resolveConfig(toml, env, {
    lang: "ru",
    ai: { api_key: "cli-secret" },
  });
  expect(config.lang).toBe("ru");
  expect(config.ai.api_key).toBe("cli-secret");
  expect(resolveConfig(toml, env).ai.api_key).toBe("global-secret");
  expect(
    resolveConfig(toml, {
      MY_KEY: "named-secret",
      OPENAI_API_KEY: "provider-secret",
    }).ai.api_key,
  ).toBe("named-secret");
  expect(
    resolveConfig(toml, { OPENAI_API_KEY: "provider-secret" }).ai.api_key,
  ).toBe("provider-secret");
  expect(resolveConfig(toml, {}).ai.api_key).toBe("file-secret");
  expect(JSON.stringify(maskConfig(config))).not.toContain("cli-secret");
  expect(() => resolveConfig('[ai]\nprovider = "custom"', {})).toThrow();
  expect(() => resolveConfig('detail = "invalid"', {})).toThrow();
});

it("parses NUL-delimited paths, rename pairs, and rejects malformed status", () => {
  expect(parseStatus("R  new name\0old name\0?? odd\nfile\0")).toEqual([
    {
      indexStatus: "R",
      worktreeStatus: " ",
      path: "new name",
      oldPath: "old name",
    },
    { indexStatus: "?", worktreeStatus: "?", path: "odd\nfile" },
  ]);
  expect(() => parseStatus("R  missing\0")).toThrow();
});

it("inspects unusual names and detects in-progress operations", async () => {
  const root = await setup();
  const name = "odd $() \nfile";
  await writeFile(join(root, name), "hello");
  expect((await status(root))[0].path).toBe(name);
  const result = await preflight(root);
  expect(result.root).toBe(root);
  await writeFile(join(result.gitDirectory, "MERGE_HEAD"), "test");
  await expect(preflight(root)).rejects.toMatchObject({
    code: "GIT_OPERATION_IN_PROGRESS",
  });
});

it("detects sparse checkouts and detached HEAD without blocking unborn branches", async () => {
  const root = await setup();
  expect((await preflight(root)).detached).toBe(false);
  git(root, "config", "core.sparseCheckout", "true");
  await expect(preflight(root)).rejects.toMatchObject({
    code: "SPARSE_CHECKOUT_UNSUPPORTED",
  });
  git(root, "config", "core.sparseCheckout", "false");
  git(root, "commit", "--allow-empty", "-m", "Initial");
  git(root, "checkout", "--detach");
  expect((await preflight(root)).warnings).toHaveLength(1);
  await expect(preflight(root, { push: true })).rejects.toBeInstanceOf(
    GitPreflightError,
  );
});

it("detects operation markers inside linked worktree Git directories", async () => {
  const root = await setup();
  git(root, "commit", "--allow-empty", "-m", "Initial");
  const parent = await setup();
  const worktree = join(parent, "linked");
  git(root, "worktree", "add", "-b", "linked", worktree);
  await mkdir(join(worktree, "sub"));
  const result = await preflight(join(worktree, "sub"));
  await writeFile(join(result.gitDirectory, "CHERRY_PICK_HEAD"), "test");
  await expect(preflight(worktree)).rejects.toMatchObject({
    code: "GIT_OPERATION_IN_PROGRESS",
  });
});

it("rejects unmerged index entries even without a merge marker", async () => {
  const root = await setup();
  const oid = execFileSync(
    "git",
    ["-C", root, "hash-object", "-w", "--stdin"],
    { input: "content", encoding: "utf8" },
  ).trim();
  execFileSync("git", ["-C", root, "update-index", "--index-info"], {
    input: `100644 ${oid} 1\tconflict.txt\n100644 ${oid} 2\tconflict.txt\n`,
  });
  await expect(preflight(root)).rejects.toMatchObject({ code: "GIT_UNMERGED" });
});

it("preserves staged rename paths with spaces", async () => {
  const root = await setup();
  await writeFile(join(root, "old name"), "content");
  git(root, "add", "--", "old name");
  git(root, "commit", "-m", "Initial");
  git(root, "mv", "old name", "new name");
  expect(await status(root)).toEqual([
    {
      indexStatus: "R",
      worktreeStatus: " ",
      path: "new name",
      oldPath: "old name",
    },
  ]);
});
