import { realpath } from "node:fs/promises";
import { isAbsolute, join, relative, resolve, sep } from "node:path";
import { loadConfig } from "../config/config.js";
import {
  discover,
  indexSchema,
  type ProjectIndex,
} from "../discovery/index.js";
import { repositoryRoot, status } from "../git/git.js";
import { projectFor } from "../grouper.js";
import { InitError, replaceFile, safeRead } from "./init.js";

export async function check(cwd: string, requested?: string) {
  const root = await repositoryRoot(cwd);
  const target = await realpath(requested ? resolve(cwd, requested) : root);
  const rel = relative(root, target);
  if (rel === ".." || rel.startsWith(`..${sep}`) || isAbsolute(rel))
    throw new InitError(
      "INVALID_PATH",
      "The requested path must be inside the repository.",
    );
  const subtree = rel.split(sep).join("/");
  const inTree = (path: string) =>
    !subtree || path === subtree || path.startsWith(`${subtree}/`);
  const config = await loadConfig(root);
  const path = join(root, ".bitcommit", "index.json");
  const content = await safeRead(path);
  let previous: ProjectIndex | undefined;
  if (content !== null) {
    try {
      previous = indexSchema.parse(JSON.parse(content));
    } catch {
      throw new InitError(
        "INDEX_INVALID",
        "Invalid .bitcommit/index.json; correct it before continuing.",
      );
    }
  }
  const index = await discover(root, config, previous);
  await replaceFile(path, `${JSON.stringify(index, null, 2)}\n`);
  const projects = index.projects.filter(
    (project) =>
      !project.excluded &&
      (project.path === "." ? !subtree : inTree(project.path)),
  );
  const resolvedProjects = projects.map((project) => ({
    ...project,
    effectiveScope:
      config.scopes.find((entry) => entry.path === project.path)?.scope ??
      project.scope ??
      project.inferredScope,
  }));
  const changes = (await status(root))
    .filter((entry) => inTree(entry.path))
    .map((entry) => ({ ...entry, ...projectFor(entry.path, index, config) }));
  return { grouping: config.grouping, projects: resolvedProjects, changes };
}
