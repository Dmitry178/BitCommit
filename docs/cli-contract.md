# CLI Contract

The executable is `bitcommit`, runnable through `npx bitcommit`. The package also exposes `bcm` as an alias for the same executable. Commands are `init`, `check [path]`, `exclude <path...>`, `include <path...>`, `plan`, `apply`, `run`, and `mcp`.

- `init --force` repairs configuration without replacing user values.
- `exclude <path...>` adds exact untracked paths to the local Git exclude file; see [local Git exclusions](local-exclusions.md).
- `include <path...>` removes matching exact rules from the local Git exclude file and force-stages explicitly selected ignored, untracked files.
- `plan --all` / `-a`, `--mode atomic|monorepo|single`, `--style`, `--detail`, and `--lang` control selection and generation. `--mode` specifies grouping, not execution.
- `apply --dry-run` previews; `--push` requests a push.
- `run` performs the non-interactive pipeline; `--all` / `-a` selects all eligible changes when no staged changes exist, and `--push` requests a push.
- Commands support `--format text|json` and `--json`; JSON output is one structured result on stdout, with diagnostics on stderr. `mcp` reserves stdout for protocol messages.

Exit codes: `0` success, `1` invalid input, configuration, provider, Git, or execution failure, and `2` no changes to commit or no projects found during `check`. Errors have stable machine-readable codes and actionable messages. JSON results include success status, operation, data or error, and warnings; partial application includes created commits and recovery state.

Diagnostic logs are written under `.bitcommit/logs/` using timestamped `<date-time>-<command>.log` names. Logging failures must be reported without exposing secrets or corrupting operation results.

Interactive prompts require a TTY and are disabled for JSON and non-interactive invocation. Handle SIGINT and SIGTERM, terminate child processes, and report any committed or unreconciled state. Never print credentials or raw sensitive diffs.

`plan` reports the number of commit groups and terminal progress as completed/total and percentage. For regeneration the total is the number of entries selected for regeneration, not the size of the whole plan; also report that plan size. On completion list regenerated IDs, versions, and projects. In non-TTY text mode use plain progress messages without terminal control sequences. JSON and MCP never emit progress bars or additional stdout messages.
