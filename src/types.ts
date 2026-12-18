export type Operation =
  "init" | "check" | "exclude" | "include" | "plan" | "apply" | "run";
export type ExitCode = 0 | 1 | 2;

export interface Diagnostic {
  code: string;
  message: string;
}

export interface OperationError extends Diagnostic {
  details: Record<string, unknown>;
}

export interface OperationResult {
  schemaVersion: 1;
  operation: Operation;
  ok: boolean;
  exitCode: ExitCode;
  data: unknown;
  warnings: Diagnostic[];
  error: OperationError | null;
}
