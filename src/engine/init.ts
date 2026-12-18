import { randomUUID } from "node:crypto";
import { constants } from "node:fs";
import { lstat, mkdir, open, rename, rm } from "node:fs/promises";
import { join } from "node:path";
import {
  configSections,
  configTemplate,
  resolveConfig,
} from "../config/config.js";
import {
  discover,
  indexSchema,
  type ProjectIndex,
} from "../discovery/index.js";
import { repositoryRoot } from "../git/git.js";

export class InitError extends Error {
  constructor(
    public readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export async function safeRead(path: string): Promise<string | null> {
  let handle: Awaited<ReturnType<typeof open>>;
  try {
    handle = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
  try {
    if (!(await handle.stat()).isFile())
      throw new InitError(
        "UNSAFE_STATE",
        "A state path is not a regular file.",
      );
    return await handle.readFile("utf8");
  } finally {
    await handle.close();
  }
}

async function createIfMissing(
  path: string,
  content: string,
): Promise<boolean> {
  try {
    const handle = await open(
      path,
      constants.O_WRONLY |
        constants.O_CREAT |
        constants.O_EXCL |
        constants.O_NOFOLLOW,
      0o600,
    );
    try {
      await handle.writeFile(content, "utf8");
    } finally {
      await handle.close();
    }
    return true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "EEXIST") {
      await safeRead(path);
      return false;
    }
    throw error;
  }
}

export async function replaceFile(
  path: string,
  content: string,
): Promise<void> {
  await safeRead(path);
  const tmp = `${path}.${randomUUID()}.tmp`;
  try {
    const handle = await open(
      tmp,
      constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL,
      0o600,
    );
    try {
      await handle.writeFile(content, "utf8");
    } finally {
      await handle.close();
    }
    await rename(tmp, path);
  } finally {
    await rm(tmp, { force: true });
  }
}

export interface InitResult {
  status: "created" | "repaired" | "existing";
  projectCount: number;
  configPath: string;
}

export async function initialize(
  cwd: string,
  force: boolean,
): Promise<InitResult> {
  let root: string;
  try {
    root = await repositoryRoot(cwd);
  } catch {
    throw new InitError(
      "NOT_GIT_REPOSITORY",
      "Run this command inside a Git working tree.",
    );
  }
  const dir = join(root, ".bitcommit");
  try {
    await mkdir(dir);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
  }
  if (!(await lstat(dir)).isDirectory())
    throw new InitError(
      "UNSAFE_STATE",
      ".bitcommit must be a directory, not a symbolic link.",
    );
  const configPath = join(dir, "config.toml");
  const indexPath = join(dir, "index.json");
  await createIfMissing(join(dir, ".gitignore"), "*\n");
  const created = await createIfMissing(configPath, configTemplate);
  let content = await safeRead(configPath);
  if (content === null)
    throw new InitError(
      "CONFIG_ERROR",
      "Configuration disappeared during initialization.",
    );
  let config: ReturnType<typeof resolveConfig>;
  try {
    config = resolveConfig(content);
  } catch {
    throw new InitError(
      "CONFIG_INVALID",
      "Invalid .bitcommit/config.toml; correct the configuration before continuing.",
    );
  }
  let repaired = false;
  if (force && !created) {
    const additions = Object.values(configSections).filter(
      (section) => !content?.includes(section.split("\n")[0]),
    );
    if (additions.length) {
      content = `${content}${content.endsWith("\n") ? "" : "\n"}\n${additions.join("\n\n")}\n`;
      await replaceFile(configPath, content);
      repaired = true;
    }
  }
  const rawIndex = await safeRead(indexPath);
  let previous: ProjectIndex | undefined;
  if (rawIndex !== null) {
    try {
      previous = indexSchema.parse(JSON.parse(rawIndex));
    } catch {
      throw new InitError(
        "INDEX_INVALID",
        "Invalid .bitcommit/index.json; correct it before continuing.",
      );
    }
  }
  const index = await discover(root, config, previous);
  await replaceFile(indexPath, `${JSON.stringify(index, null, 2)}\n`);
  return {
    status: created ? "created" : repaired ? "repaired" : "existing",
    projectCount: index.projects.filter((project) => !project.excluded).length,
    configPath: ".bitcommit/config.toml",
  };
}
