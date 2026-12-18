# Testing

Use Vitest for unit and integration coverage. Run Git integration tests in isolated temporary repositories with controlled identities, hooks, and configuration. Mock AI HTTP services and test malformed responses and provider errors without real credentials.

Required coverage:

- CLI argument parsing, JSON output, exit codes, non-interactive behavior, and MCP protocol/tool parity.
- Configuration precedence, safe initialization and repair, and secret masking.
- Nested Git ignore rules, tracked ignored files, project discovery, index edits, exclusions, and deterministic grouping.
- Local Git exclusions: exact literal paths and directory descendants, special characters, repeated requests, tracked and staged paths, all-or-nothing validation, higher-precedence negations, permissions, concurrent changes, symlink safety, linked worktrees, and CLI/MCP parity.
- Include: local rule removal, force-staging a selected file ignored by `.gitignore`, directory and symlink rejection, preservation of unrelated index entries, and partial-failure reporting.
- Filtering, mandatory secret exclusions, rename handling, budgeting, local-model fallback, response validation, formatting, and language.
- Staged-only selection, partial staging, unstaged changes to the same file, untracked files, deletions, renames, unusual filenames and modes.
- Symlink creation, modification, deletion, dangling and external targets, and secret filtering without following links; selected submodule changes and independent execution inside a submodule; sparse-checkout rejection for plan, apply, and run and safe init/check behavior.
- Stale plans, edited plans, preflight markers, detached HEAD, dry-run, hooks, signals, concurrent index changes, and push failures.
- Multiple commits, disabled entries, failures and crashes before and after ref updates and index reconciliation, progress recovery, and prevention of duplicate commits.
- Journal durability and every transition, existing lock contention, index changes while acquiring the lock, ref races, hook-modified trees, unexpected hook-created commits, and both index fingerprints during interrupted reconciliation.
- Strict schema validation, unsupported versions, object formats, missing Git objects, manual plan edits, project-index refresh, and consistent CLI/MCP result envelopes.
- Incremental generation, interrupted resume, selective regeneration, feedback and version history, no-op approved plans, and progress totals.
- Partial apply, incremental plan removal, remaining snapshot rebinding, failures between journal/plan/binding writes, and safe retry prevention.
- `run` with existing plans, missing configuration, no detected projects, empty selection, generation failures, and explicit `--all`.

Verify actual HEAD trees, real index entries, and working-tree bytes before and after application. A passing test must demonstrate that unrelated staged and unstaged changes remain intact. Safety tests gate enabling apply.
