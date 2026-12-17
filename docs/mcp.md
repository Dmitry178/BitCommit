# MCP Interface

`bitcommit mcp` starts a local stdio MCP server. Protocol messages exclusively use stdout; diagnostics go to stderr. It uses the same engine, settings, validation, privacy rules, and Git safety as the CLI.

Expose these tools:

- `bitcommit_check`: optional repository path; returns discovered projects and grouped status.
- `bitcommit_exclude`: repository path and a nonempty array of literal paths relative to it; adds them to Git's local exclude file under the [local exclusions contract](local-exclusions.md). This is an explicit write operation.
- `bitcommit_plan`: repository path and optional grouping, style, detail, language, selection, and other plan settings; creates a plan but does not apply or push it.
- `bitcommit_apply`: repository path, optional dry-run and push; validates and applies the existing plan.

Each tool returns structured operation data, warnings, and stable errors, including partial-application and recovery details where applicable. Tool schemas validate input. No interactive prompts occur, and apply requires a distinct explicit tool call. Repository paths must resolve to a valid Git worktree; all usual write boundaries apply.
