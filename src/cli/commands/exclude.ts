import { exclude } from "../../engine/exclude.js";
import { InitError } from "../../engine/init.js";
import { failure } from "../../errors.js";
import type { OperationResult } from "../../types.js";

export async function excludeCommand(
  cwd: string,
  paths: string[],
): Promise<OperationResult> {
  try {
    const { warnings, ...data } = await exclude(cwd, paths);
    return {
      schemaVersion: 1,
      operation: "exclude",
      ok: true,
      exitCode: 0,
      data,
      warnings: warnings.map((message) => ({
        code: "EXCLUDE_INEFFECTIVE",
        message,
      })),
      error: null,
    };
  } catch (error) {
    if (error instanceof InitError)
      return failure("exclude", error.code, error.message);
    return failure(
      "exclude",
      "EXCLUDE_FAILED",
      "Could not update the local Git exclude file. Check paths, permissions, and locks.",
    );
  }
}
