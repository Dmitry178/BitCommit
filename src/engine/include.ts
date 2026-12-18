import { lstat } from "node:fs/promises";
import { isAbsolute, relative, resolve, sep } from "node:path";
import { git, repositoryRoot } from "../git/git.js";
import { updateExclusions } from "./exclude.js";
import { InitError } from "./init.js";

export async function include(cwd: string, inputs: string[]) {
  const root = await repositoryRoot(cwd);
  const ignored: string[] = [];
  for (const input of inputs) {
    const absolute = resolve(cwd, input);
    const rel = relative(root, absolute);
    if (
      !rel ||
      rel === ".." ||
      rel.startsWith(`..${sep}`) ||
      isAbsolute(rel) ||
      rel.split(sep).includes(".git")
    ) {
      throw new InitError(
        "INVALID_PATH",
        "Paths must be inside the worktree and outside Git metadata.",
      );
    }
    if (!(await lstat(absolute)).isFile()) {
      throw new InitError(
        "INVALID_PATH",
        "Include accepts individual regular files only.",
      );
    }
    const path = rel.split(sep).join("/");
    const tracked = await git(root, [
      "--literal-pathspecs",
      "ls-files",
      "-z",
      "--cached",
      "--",
      path,
    ]);
    if (tracked) continue;
    try {
      await git(root, ["check-ignore", "-q", "--", path]);
      ignored.push(path);
    } catch (error) {
      if ((error as { code?: unknown }).code !== 1) throw error;
    }
  }
  const result = await updateExclusions(cwd, inputs, "include");
  const paths = [...new Set(ignored)];
  if (paths.length) {
    try {
      await git(root, ["--literal-pathspecs", "add", "-f", "--", ...paths]);
    } catch {
      throw new InitError(
        "INCLUDE_STAGE_FAILED",
        "Local exclusion rules may have been removed, but Git could not stage the requested files. Inspect Git status and local exclusions.",
      );
    }
  }
  return {
    ...result,
    staged: paths,
    warnings: result.warnings.filter(
      (message) =>
        !paths.some(
          (path) =>
            message ===
            `Git is still ignoring ${path}; inspect other ignore rules.`,
        ),
    ),
  };
}
