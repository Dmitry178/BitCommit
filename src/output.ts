import type { OperationResult } from "./types.js";

type DisplayChange = {
  indexStatus: string;
  worktreeStatus: string;
};

function displayStatus(change: DisplayChange): string {
  return change.indexStatus === "?" && change.worktreeStatus === "?"
    ? "U"
    : `${change.indexStatus}${change.worktreeStatus}`.trim();
}

function describeStatus(status: string): string {
  const descriptions: Record<string, string> = {
    U: "Untracked",
    M: "Modified",
    A: "Added",
    D: "Deleted",
    R: "Renamed",
    C: "Copied",
    T: "Type changed",
    "??": "Untracked",
    "!!": "Ignored",
    DD: "Unmerged (both deleted)",
    AU: "Unmerged (added by us)",
    UD: "Unmerged (deleted by them)",
    UA: "Unmerged (added by them)",
    DU: "Unmerged (deleted by us)",
    AA: "Unmerged (both added)",
    UU: "Unmerged (both modified)",
  };
  if (descriptions[status]) return descriptions[status];
  if (status.length === 2) {
    const staged = descriptions[status[0]] ?? status[0];
    const unstaged = descriptions[status[1]] ?? status[1];
    return `${staged} in index, ${unstaged.toLowerCase()} in working tree`;
  }
  return "Unknown status";
}

export function renderResult(
  result: OperationResult,
  format: "text" | "json",
  options: { bold?: boolean } = {},
): string {
  if (format === "json") {
    return JSON.stringify(result);
  }
  if (result.error) {
    return `${result.error.code}: ${result.error.message}`;
  }
  if (result.operation === "init" && result.data) {
    const data = result.data as {
      status: "created" | "repaired" | "existing";
      projectCount: number;
      configPath: string;
    };
    const message =
      data.status === "created"
        ? "Initialized BitCommit project."
        : data.status === "repaired"
          ? "Repaired BitCommit project configuration."
          : "BitCommit project is already initialized.";
    return `${message}\nIndexed ${data.projectCount} project${data.projectCount === 1 ? "" : "s"}.\nReview and configure ${data.configPath} before generating a plan.`;
  }
  if (result.operation === "check" && result.data) {
    const data = result.data as {
      grouping: "atomic" | "monorepo" | "single";
      projects: { path: string; effectiveScope: string }[];
      changes: {
        path: string;
        project: string;
        indexStatus: string;
        worktreeStatus: string;
      }[];
    };
    const projects = data.projects
      .map((p) => `- ${p.path} (${p.effectiveScope})`)
      .join("\n");
    const groups = new Map<string, typeof data.changes>();
    for (const change of data.changes) {
      groups.set(change.project, [
        ...(groups.get(change.project) ?? []),
        change,
      ]);
    }
    const changes = [...groups.entries()]
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
      .map(
        ([project, files]) =>
          `${project}:\n${files
            .map((c) => {
              const status = displayStatus(c);
              const untracked =
                c.indexStatus === "?" && c.worktreeStatus === "?";
              const unmerged = [
                "DD",
                "AU",
                "UD",
                "UA",
                "DU",
                "AA",
                "UU",
              ].includes(`${c.indexStatus}${c.worktreeStatus}`);
              const staged = !untracked && !unmerged && c.indexStatus !== " ";
              const suffix =
                staged && c.worktreeStatus === " "
                  ? " (staged)"
                  : staged && c.worktreeStatus !== " "
                    ? " (staged and unstaged)"
                    : "";
              return `- [${status}] ${c.path}${suffix}`;
            })
            .join("\n")}`,
      )
      .join("\n");
    const descriptions = {
      atomic: "One commit per file or a tightly coupled group of files",
      monorepo: "One commit per detected project, plus a root group",
      single: "All selected changes in one commit",
    };
    const statuses = [...new Set(data.changes.map(displayStatus))].sort();
    const legend = statuses
      .map((status) => `  ${status} – ${describeStatus(status)}`)
      .join("\n");
    const bold = (text: string) =>
      options.bold ? `\u001b[1m${text}\u001b[22m` : text;
    return `${bold("Grouping:")} ${data.grouping} – ${descriptions[data.grouping]}.\n\n${bold(`Found ${data.projects.length} project(s).`)}${projects ? `\n${projects}` : ""}\n\n${bold(`Changes: ${data.changes.length}`)}${changes ? `\n\n${changes}\n\n${bold("Legend:")}\n${legend}` : ""}`;
  }
  if (result.operation === "exclude" && result.data) {
    const data = result.data as {
      added: string[];
      alreadyPresent: string[];
      excludeFile: string;
    };
    return `Updated ${data.excludeFile}.\nAdded: ${data.added.length}; already present: ${data.alreadyPresent.length}.${result.warnings.map((w) => `\nWarning: ${w.message}`).join("")}`;
  }
  if (result.operation === "include" && result.data) {
    const data = result.data as {
      removed: string[];
      notFound: string[];
      excludeFile: string;
      staged: string[];
    };
    return `Updated ${data.excludeFile}.\nRemoved: ${data.removed.length}; not found: ${data.notFound.length}.\nStaged: ${data.staged.length}.${result.warnings.map((w) => `\nWarning: ${w.message}`).join("")}`;
  }
  return "Operation completed successfully.";
}
