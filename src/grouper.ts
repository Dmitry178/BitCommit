import { posix } from "node:path";
import { type Config, excludedFromPlanning } from "./config/config.js";
import type { ProjectIndex } from "./discovery/index.js";

export interface ChangeGroup {
  project: string;
  scope: string | null;
  files: string[];
}

export function projectFor(
  path: string,
  index: ProjectIndex,
  config: Config,
): { project: string; scope: string | null } {
  const project = index.projects
    .filter(
      (p) => !p.excluded && p.path !== "." && path.startsWith(`${p.path}/`),
    )
    .sort((a, b) => b.path.length - a.path.length)[0];
  if (!project) return { project: "root", scope: null };
  return {
    project: project.path,
    scope:
      config.scopes.find((s) => s.path === project.path)?.scope ??
      project.scope ??
      project.inferredScope,
  };
}

const pairs: [RegExp, string[]][] = [
  [
    /^package\.json$/,
    [
      "package-lock.json",
      "pnpm-lock.yaml",
      "yarn.lock",
      "bun.lock",
      "bun.lockb",
    ],
  ],
  [/^Cargo\.toml$/, ["Cargo.lock"]],
  [
    /^(pyproject\.toml|requirements\.txt|Pipfile)$/,
    ["uv.lock", "poetry.lock", "pdm.lock", "Pipfile.lock"],
  ],
  [/^go\.mod$/, ["go.sum"]],
  [/^composer\.json$/, ["composer.lock"]],
  [/^Gemfile$/, ["Gemfile.lock"]],
  [/^(.+\.csproj|packages\.config)$/, ["packages.lock.json"]],
];

function localeKey(file: string, dirs: string[]): string | null {
  const parts = file.split("/");
  const lproj = parts.findIndex((part) =>
    /^[a-z]{2,3}(?:[-_][A-Za-z0-9]+)*\.lproj$/i.test(part),
  );
  if (lproj >= 0 && posix.basename(file) === "Localizable.strings") {
    parts[lproj] = "*.lproj";
    return parts.join("/");
  }
  const i = parts.findIndex((part) => dirs.includes(part));
  const name = posix.basename(file);
  const ext = posix.extname(name).toLowerCase();
  const valid = [
    ".json",
    ".yaml",
    ".yml",
    ".toml",
    ".po",
    ".pot",
    ".ftl",
    ".properties",
    ".xml",
    ".arb",
    ".strings",
  ];
  if (!valid.includes(ext)) return null;
  if (i >= 0) {
    const tail = parts.slice(i + 1);
    if (tail.length === 0) return null;
    if (tail.length > 1 && /^[a-z]{2,3}(?:[-_][A-Za-z0-9]+)*$/i.test(tail[0]))
      tail.shift();
    else
      tail[tail.length - 1] =
        tail.at(-1)?.replace(/^[a-z]{2,3}(?:[-_][A-Za-z0-9]+)*\./i, "*.") ?? "";
    if (
      tail.length === 1 &&
      /^[a-z]{2,3}(?:[-_][A-Za-z0-9]+)*\.[^.]+$/i.test(tail[0])
    )
      tail[0] = `*${ext}`;
    return `${parts.slice(0, i + 1).join("/")}/${tail.join("/")}`;
  }
  const suffix = name.match(
    /^(.*?)[._-]([a-z]{2,3}(?:[-_][A-Za-z0-9]+)*)\.[^.]+$/i,
  );
  return suffix ? `${posix.dirname(file)}/${suffix[1]}.*${ext}` : null;
}

export function groupChanges(
  files: string[],
  mode: Config["grouping"],
  index: ProjectIndex,
  config: Config,
): ChangeGroup[] {
  const paths = [...new Set(files)]
    .filter((file) => !excludedFromPlanning(file, config.ignore.exclude_paths))
    .sort();
  if (!paths.length) return [];
  if (mode === "single")
    return [{ project: "root", scope: null, files: paths }];
  if (mode === "monorepo") {
    const groups = new Map<string, ChangeGroup>();
    for (const file of paths) {
      const meta = projectFor(file, index, config);
      const group = groups.get(meta.project) ?? { ...meta, files: [] };
      group.files.push(file);
      groups.set(meta.project, group);
    }
    return [...groups.values()].sort((a, b) =>
      a.files[0] < b.files[0] ? -1 : a.files[0] > b.files[0] ? 1 : 0,
    );
  }
  const remaining = new Set(paths);
  const groups: ChangeGroup[] = [];
  const take = (files: string[]) => {
    const selected = files.filter((p) => remaining.has(p)).sort();
    if (!selected.length) return;
    for (const path of selected) remaining.delete(path);
    groups.push({ ...projectFor(selected[0], index, config), files: selected });
  };
  if (config.atomic.group_lockfiles) {
    for (const file of paths) {
      if (!remaining.has(file)) continue;
      const names = pairs
        .filter(([pattern]) => pattern.test(posix.basename(file)))
        .flatMap(([, locks]) => locks);
      const locks = names
        .map((name) => posix.join(posix.dirname(file), name))
        .filter((path) => remaining.has(path));
      if (locks.length) take([file, ...locks]);
    }
  }
  if (config.atomic.group_i18n) {
    const dirs = [
      ...new Set([
        "locales",
        "locale",
        "i18n",
        "translations",
        "lang",
        "langs",
        "messages",
        "l10n",
        ...config.atomic.i18n_directories,
      ]),
    ];
    const buckets = new Map<string, string[]>();
    for (const file of remaining) {
      const key = localeKey(file, dirs);
      if (key) buckets.set(key, [...(buckets.get(key) ?? []), file]);
    }
    for (const bucket of buckets.values()) if (bucket.length > 1) take(bucket);
  }
  if (config.atomic.group_tests) {
    for (const file of paths) {
      if (!remaining.has(file)) continue;
      const dir = posix.dirname(file),
        ext = posix.extname(file),
        name = posix.basename(file, ext);
      if (
        ![".ts", ".rs", ".go", ".py"].includes(ext) ||
        /(?:\.test|\.spec|_test)$/.test(name) ||
        name.startsWith("test_")
      )
        continue;
      const names =
        ext === ".ts"
          ? [`${name}.test.ts`, `${name}.spec.ts`]
          : ext === ".py"
            ? [`test_${name}.py`, `${name}_test.py`]
            : [`${name}_test${ext}`];
      const tests = names
        .map((n) => posix.join(dir, n))
        .filter(
          (p) =>
            remaining.has(p) &&
            projectFor(p, index, config).project ===
              projectFor(file, index, config).project,
        );
      if (tests.length) take([file, ...tests]);
    }
  }
  for (const file of remaining) take([file]);
  return groups.sort((a, b) =>
    a.files[0] < b.files[0] ? -1 : a.files[0] > b.files[0] ? 1 : 0,
  );
}
