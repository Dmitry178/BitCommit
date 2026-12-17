import { execFile } from "node:child_process";
import { access } from "node:fs/promises";
import { promisify } from "node:util";

const execute = promisify(execFile);

export async function git(cwd: string, args: string[]): Promise<string> {
  const { stdout } = await execute("git", args, {
    cwd,
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
    env: { ...process.env, GIT_OPTIONAL_LOCKS: "0" },
  });
  return stdout;
}

export async function repositoryRoot(cwd: string): Promise<string> {
  const inside = (
    await git(cwd, ["rev-parse", "--is-inside-work-tree"])
  ).trim();
  if (inside !== "true") throw new Error("Not inside a Git working tree.");
  return (await git(cwd, ["rev-parse", "--show-toplevel"])).replace(
    /\r?\n$/,
    "",
  );
}

export interface GitStatusEntry {
  indexStatus: string;
  worktreeStatus: string;
  path: string;
  oldPath?: string;
}

export function parseStatus(output: string): GitStatusEntry[] {
  const records = output.split("\0");
  if (records.at(-1) !== "") throw new Error("Malformed Git status output.");
  records.pop();
  const entries: GitStatusEntry[] = [];
  for (let i = 0; i < records.length; i++) {
    const record = records[i];
    if (!record || record.length < 4 || record[2] !== " ")
      throw new Error("Malformed Git status output.");
    const indexStatus = record[0];
    const worktreeStatus = record[1];
    const path = record.slice(3);
    if (!path) throw new Error("Malformed Git status output.");
    let oldPath: string | undefined;
    if (/[RC]/.test(indexStatus + worktreeStatus)) {
      oldPath = records[++i];
      if (!oldPath) throw new Error("Malformed Git rename status output.");
    }
    entries.push({
      indexStatus,
      worktreeStatus,
      path,
      ...(oldPath !== undefined && { oldPath }),
    });
  }
  return entries;
}

export async function status(cwd: string): Promise<GitStatusEntry[]> {
  return parseStatus(
    await git(cwd, ["status", "--porcelain=v1", "-z", "-uall"]),
  );
}

export class GitPreflightError extends Error {
  constructor(
    public readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

async function exists(path: string): Promise<boolean> {
  try {
    await access(path);
    return true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return false;
    throw error;
  }
}

async function optionalGit(
  root: string,
  args: string[],
): Promise<string | null> {
  try {
    return await git(root, args);
  } catch (error) {
    if ((error as { code?: unknown }).code === 1) return null;
    throw error;
  }
}

export async function preflight(
  cwd: string,
  options: { push?: boolean } = {},
): Promise<{
  root: string;
  gitDirectory: string;
  detached: boolean;
  warnings: string[];
}> {
  const root = await repositoryRoot(cwd);
  const gitDirectory = (
    await git(root, ["rev-parse", "--absolute-git-dir"])
  ).replace(/\r?\n$/, "");
  const markers = [
    "MERGE_HEAD",
    "REBASE_HEAD",
    "CHERRY_PICK_HEAD",
    "REVERT_HEAD",
    "BISECT_LOG",
    "rebase-merge",
    "rebase-apply",
  ];
  for (const marker of markers) {
    const path = (
      await git(root, [
        "rev-parse",
        "--path-format=absolute",
        "--git-path",
        marker,
      ])
    ).replace(/\r?\n$/, "");
    if (await exists(path))
      throw new GitPreflightError(
        "GIT_OPERATION_IN_PROGRESS",
        `A Git operation is in progress (${marker}).`,
      );
  }
  const sparse = await optionalGit(root, [
    "config",
    "--bool",
    "--get",
    "core.sparseCheckout",
  ]);
  if (sparse?.trim() === "true")
    throw new GitPreflightError(
      "SPARSE_CHECKOUT_UNSUPPORTED",
      "Sparse checkout is not supported for this operation.",
    );
  const entries = await status(root);
  if (
    entries.some(
      ({ indexStatus: x, worktreeStatus: y }) =>
        x === "U" ||
        y === "U" ||
        (x === "A" && y === "A") ||
        (x === "D" && y === "D"),
    )
  )
    throw new GitPreflightError(
      "GIT_UNMERGED",
      "Resolve unmerged index entries before continuing.",
    );
  const ref = await optionalGit(root, ["symbolic-ref", "-q", "HEAD"]);
  const detached = ref === null;
  if (detached && options.push)
    throw new GitPreflightError(
      "DETACHED_HEAD",
      "Cannot push from a detached HEAD.",
    );
  return {
    root,
    gitDirectory,
    detached,
    warnings: detached ? ["HEAD is detached."] : [],
  };
}
