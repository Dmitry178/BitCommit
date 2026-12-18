import { constants } from "node:fs";
import { lstat, open, realpath, rename, rm } from "node:fs/promises";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { git, repositoryRoot } from "../git/git.js";
import { InitError } from "./init.js";

export async function updateExclusions(
  cwd: string,
  inputs: string[],
  operation: "exclude" | "include",
) {
  const root = await repositoryRoot(cwd);
  const targetFile = (
    await git(root, [
      "rev-parse",
      "--path-format=absolute",
      "--git-path",
      "info/exclude",
    ])
  ).replace(/\r?\n$/, "");
  const gitDir = (await git(root, ["rev-parse", "--git-common-dir"])).trim();
  const common = await realpath(resolve(root, gitDir));
  if ((await realpath(dirname(targetFile))) !== join(common, "info"))
    throw new InitError("UNSAFE_STATE", "Unsafe Git exclude directory.");
  const paths: { path: string; directory: boolean; rule: string }[] = [];
  for (const input of inputs) {
    if (/[\0\r\n]/.test(input))
      throw new InitError(
        "INVALID_PATH",
        "Paths containing line breaks are not supported.",
      );
    const absolute = resolve(cwd, input);
    const rel = relative(root, absolute);
    if (
      !rel ||
      rel === ".." ||
      rel.startsWith(`..${sep}`) ||
      isAbsolute(rel) ||
      rel.split(sep).includes(".git")
    )
      throw new InitError(
        "INVALID_PATH",
        "Paths must be inside the worktree and outside Git metadata.",
      );
    let current = root;
    for (const part of rel.split(sep)) {
      current = join(current, part);
      if ((await lstat(current)).isSymbolicLink())
        throw new InitError(
          "INVALID_PATH",
          "Symbolic links are not supported for local exclusions.",
        );
    }
    const directory = (await lstat(absolute)).isDirectory();
    const path = rel.split(sep).join("/");
    if (operation === "exclude") {
      const tracked = await git(root, [
        "--literal-pathspecs",
        "ls-files",
        "-z",
        "--cached",
        "--",
        path,
      ]);
      if (tracked)
        throw new InitError(
          "TRACKED_PATH",
          "Tracked paths cannot be excluded. No changes were made.",
        );
    }
    const escaped = path
      .replace(/[\\*?[\]]/g, "\\$&")
      .replace(/ +$/, (spaces) => "\\ ".repeat(spaces.length));
    paths.push({ path, directory, rule: `/${escaped}${directory ? "/" : ""}` });
  }
  const lockPath = `${targetFile}.bitcommit.lock`;
  const lock = await open(
    lockPath,
    constants.O_CREAT |
      constants.O_EXCL |
      constants.O_WRONLY |
      constants.O_NOFOLLOW,
    0o600,
  );
  const temp = `${lockPath}.tmp`;
  let tempCreated = false;
  try {
    const file = await open(
      targetFile,
      constants.O_RDONLY | constants.O_NOFOLLOW,
    );
    let original: Buffer, mode: number;
    try {
      const st = await file.stat();
      if (!st.isFile())
        throw new InitError(
          "UNSAFE_STATE",
          "Git exclude file is not a regular file.",
        );
      mode = st.mode & 0o777;
      original = await file.readFile();
    } finally {
      await file.close();
    }
    const text = original.toString("utf8");
    if (!Buffer.from(text).equals(original))
      throw new InitError(
        "UNSAFE_STATE",
        "Git exclude file is not valid UTF-8.",
      );
    const lines = new Set(text.split(/\r?\n/));
    const changed: string[] = [],
      unchanged: string[] = [],
      rules: string[] = [];
    for (const item of paths) {
      if (lines.has(item.rule) === (operation === "exclude"))
        unchanged.push(item.path);
      else {
        changed.push(item.path);
        rules.push(item.rule);
        if (operation === "exclude") lines.add(item.rule);
        else lines.delete(item.rule);
      }
    }
    if (rules.length) {
      const ending = text.includes("\r\n") ? "\r\n" : "\n";
      const result =
        operation === "exclude"
          ? text +
            (text && !text.endsWith("\n") ? ending : "") +
            rules.join(ending) +
            ending
          : text.replace(/[^\r\n]*(?:\r\n|\n|$)/g, (line) =>
              rules.includes(line.replace(/\r?\n$/, "")) ? "" : line,
            );
      const output = await open(
        temp,
        constants.O_WRONLY |
          constants.O_CREAT |
          constants.O_EXCL |
          constants.O_NOFOLLOW,
        mode,
      );
      tempCreated = true;
      try {
        await output.chmod(mode);
        await output.writeFile(result);
        await output.sync();
      } finally {
        await output.close();
      }
      const current = await open(
        targetFile,
        constants.O_RDONLY | constants.O_NOFOLLOW,
      );
      try {
        if (!(await current.readFile()).equals(original))
          throw new InitError(
            "EXCLUDE_CONFLICT",
            "The Git exclude file changed concurrently.",
          );
      } finally {
        await current.close();
      }
      await rename(temp, targetFile);
      tempCreated = false;
    }
    const warnings: string[] = [];
    for (const item of paths) {
      try {
        await git(root, ["check-ignore", "-q", "--", item.path]);
        if (operation === "include")
          warnings.push(
            `Git is still ignoring ${item.path}; inspect other ignore rules.`,
          );
      } catch (error) {
        if ((error as { code?: unknown }).code !== 1) throw error;
        if (operation === "exclude")
          warnings.push(
            `Git is not ignoring ${item.path}; inspect higher-precedence rules.`,
          );
      }
    }
    return operation === "exclude"
      ? {
          added: changed,
          alreadyPresent: unchanged,
          excludeFile: targetFile,
          warnings,
        }
      : {
          removed: changed,
          notFound: unchanged,
          excludeFile: targetFile,
          warnings,
        };
  } finally {
    if (tempCreated) await rm(temp, { force: true });
    await lock.close();
    await rm(lockPath, { force: true });
  }
}

export async function exclude(cwd: string, inputs: string[]) {
  return updateExclusions(cwd, inputs, "exclude");
}
