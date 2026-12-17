import type { ExitCode, Operation, OperationResult } from "./types.js";

export function failure(
  operation: Operation,
  code: string,
  message: string,
  exitCode: Exclude<ExitCode, 0> = 1,
): OperationResult {
  return {
    schemaVersion: 1,
    operation,
    ok: false,
    exitCode,
    data: null,
    warnings: [],
    error: { code, message, details: {} },
  };
}
