import { InitError, initialize } from "../../engine/init.js";
import { failure } from "../../errors.js";
import type { OperationResult } from "../../types.js";

export async function initCommand(
  cwd: string,
  options: { force?: boolean },
): Promise<OperationResult> {
  try {
    const data = await initialize(cwd, options.force === true);
    return {
      schemaVersion: 1,
      operation: "init",
      ok: true,
      exitCode: 0,
      data,
      warnings: [],
      error: null,
    };
  } catch (error) {
    if (error instanceof InitError)
      return failure("init", error.code, error.message);
    return failure(
      "init",
      "INIT_FAILED",
      "Initialization failed. Check repository permissions and state files.",
    );
  }
}
