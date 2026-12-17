import type { OperationResult } from "./types.js";

export function renderResult(
  result: OperationResult,
  format: "text" | "json",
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
  return "Operation completed successfully.";
}
