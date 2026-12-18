import { check } from "../../engine/check.js";
import { InitError } from "../../engine/init.js";
import { failure } from "../../errors.js";
import type { OperationResult } from "../../types.js";

export async function checkCommand(
  cwd: string,
  path?: string,
): Promise<OperationResult> {
  try {
    const data = await check(cwd, path);
    if (!data.projects.length)
      return {
        ...failure("check", "NO_PROJECTS", "No projects found.", 2),
        data,
      };
    return {
      schemaVersion: 1,
      operation: "check",
      ok: true,
      exitCode: 0,
      data,
      warnings: [],
      error: null,
    };
  } catch (error) {
    if (error instanceof InitError)
      return failure("check", error.code, error.message);
    return failure(
      "check",
      "CHECK_FAILED",
      "Could not inspect the repository. Check initialization, configuration, and path.",
    );
  }
}
