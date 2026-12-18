import { expect, it } from "vitest";
import { renderResult } from "../src/output.js";
import type { OperationResult } from "../src/types.js";

it("renders only used status codes without losing staging information", () => {
  const result: OperationResult = {
    schemaVersion: 1,
    operation: "check",
    ok: true,
    exitCode: 0,
    warnings: [],
    error: null,
    data: {
      grouping: "single",
      projects: [],
      changes: [
        {
          project: "root",
          path: "unstaged",
          indexStatus: " ",
          worktreeStatus: "M",
        },
        {
          project: "root",
          path: "staged",
          indexStatus: "M",
          worktreeStatus: " ",
        },
        {
          project: "root",
          path: "both",
          indexStatus: "M",
          worktreeStatus: "M",
        },
        {
          project: "root",
          path: "conflict",
          indexStatus: "U",
          worktreeStatus: "U",
        },
      ],
    },
  };
  const text = renderResult(result, "text");
  expect(text).toContain("[M] unstaged\n");
  expect(text).toContain("[M] staged (staged)");
  expect(text).toContain("[MM] both (staged and unstaged)");
  expect(text).toContain("[UU] conflict\n");
  expect(text).toContain("M – Modified");
  expect(text).toContain("MM – Modified in index, modified in working tree");
  expect(text).toContain("UU – Unmerged (both modified)");
  expect(text).not.toContain("U – Untracked");
  expect(text).not.toContain("[ M]");
  expect(text).toContain(
    "Grouping: single – All selected changes in one commit.\n\nFound 0 project(s).\n\nChanges: 4\n\nroot:",
  );
  const formatted = renderResult(result, "text", { bold: true });
  expect(formatted).toContain("\u001b[1mGrouping:\u001b[22m");
  expect(formatted).toContain("\u001b[1mFound 0 project(s).\u001b[22m");
  expect(formatted).toContain("\u001b[1mChanges: 4\u001b[22m");
  expect(formatted).toContain("\u001b[1mLegend:\u001b[22m");
  expect(renderResult(result, "json", { bold: true })).not.toContain("\u001b");
});
