import { lstat } from "node:fs/promises";
import { basename, join, posix } from "node:path";
import { z } from "zod";
import { type Config, excludedProject } from "../config/config.js";
import { git } from "../git/git.js";

const markers = new Set([
  "package.json",
  "pyproject.toml",
  "go.mod",
  "Cargo.toml",
  "pom.xml",
  "composer.json",
  "pnpm-workspace.yaml",
  "turbo.json",
  "nx.json",
]);
const projectSchema = z
  .object({
    path: z.string().min(1),
    markers: z.array(z.string()).min(1),
    inferredScope: z.string().min(1),
    scope: z.string().min(1).nullable(),
    excluded: z.boolean(),
  })
  .strict();
export const indexSchema = z
  .object({
    schemaVersion: z.literal(1),
    updatedAt: z.iso.datetime(),
    projects: z.array(projectSchema),
  })
  .strict();
export type ProjectIndex = z.infer<typeof indexSchema>;

export async function discover(
  root: string,
  config: Config,
  previous?: ProjectIndex,
): Promise<ProjectIndex> {
  const paths = (
    await git(root, [
      "ls-files",
      "-z",
      "--cached",
      "--others",
      "--exclude-standard",
    ])
  )
    .split("\0")
    .filter(Boolean);
  const found = new Map<string, Set<string>>();
  for (const file of new Set(paths)) {
    const name = posix.basename(file);
    if (!markers.has(name) && !name.endsWith(".csproj")) continue;
    const project = posix.dirname(file);
    if (excludedProject(project, config.discovery)) continue;
    try {
      if (!(await lstat(join(root, file))).isFile()) continue;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") continue;
      throw error;
    }
    const group = found.get(project) ?? new Set<string>();
    group.add(name);
    found.set(project, group);
  }
  const old = new Map((previous?.projects ?? []).map((p) => [p.path, p]));
  const projects: ProjectIndex["projects"] = [];
  for (const [path, names] of found) {
    const prior = old.get(path);
    projects.push({
      path,
      markers: [...names].sort(),
      inferredScope: path === "." ? basename(root) : basename(path),
      scope: prior?.scope ?? null,
      excluded: prior?.excluded ?? false,
    });
    old.delete(path);
  }
  for (const project of old.values()) {
    if (project.scope !== null || project.excluded) projects.push(project);
  }
  projects.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  return { schemaVersion: 1, updatedAt: new Date().toISOString(), projects };
}
