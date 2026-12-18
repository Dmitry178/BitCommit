import { include } from "../../engine/include.js";
import { InitError } from "../../engine/init.js";
import { failure } from "../../errors.js";
import type { OperationResult } from "../../types.js";

export async function includeCommand(
  cwd: string,
  paths: string[],
): Promise<OperationResult> {
  try {
    const { warnings, ...data } = await include(cwd, paths);
    return {
      schemaVersion: 1,
      operation: "include",
      ok: true,
      exitCode: 0,
      data,
      warnings: warnings.map((message) => ({ code: "STILL_IGNORED", message })),
      error: null,
    };
  } catch (error) {
    if (error instanceof InitError)
      return failure("include", error.code, error.message);
    return failure(
      "include",
      "INCLUDE_FAILED",
      "Could not update the local Git exclude file. Check paths, permissions, and locks.",
    );
  }
}
