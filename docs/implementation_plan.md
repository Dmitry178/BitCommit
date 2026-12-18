# Implementation Plan

This plan turns the [product requirements](../PRD.md) and [specifications](README.md) into ordered, testable work. Each stage includes its own tests and documentation updates. The roadmap describes the broader sequence; the specifications define the behavior.

## 1. Project foundation

- [x] Initialize the Node.js package for Node.js >= 22.12.0, strict ESM TypeScript, and an executable entry point.
- [x] Configure the build, Vitest, Biome, package scripts, and `npx` distribution.
- [x] Establish shared operation results, stable error codes, exit codes, and text/JSON output.
- [x] Set up isolated temporary Git repositories and mock HTTP providers for tests.

**Done when:** the package builds, the executable starts, and automated checks run without live credentials.

**Verification:** Type checking, linting, tests, build, CLI help, and package dry run passed. A later dependency update cleared the reported audit advisory.

## 2. Configuration and repository access

- [x] Implement validated configuration, defaults, environment resolution, and secret masking.
- [x] Add safe Git subprocess execution, repository and worktree resolution, status parsing, and preflight checks, including sparse-checkout detection.
- [x] Implement `init`, protective state-directory settings, and non-destructive `--force` repair.
- [x] Cover malformed configuration, unusual paths, Git operation markers, and credential handling.

**Done when:** initialization is repeatable and repository inspection handles both normal repositories and linked worktrees.

**Verification:** Type checking, linting, build, and 16 tests passed, including configuration precedence, secret masking, unusual paths, conflicts, operation markers, sparse checkout, detached HEAD, and linked worktrees. Preflight is available for future `plan` and `apply` implementations, which remain disabled.

## 3. Discovery and grouping

- [x] Enumerate repository paths through Git and apply discovery and planning exclusions.
- [x] Implement project detection, editable index persistence, scope overrides, and `check [path]`.
- [x] Implement `exclude <path...>` with safe local Git exclude updates, tracked-path guards, and CLI tests.
- [x] Implement `include <path...>` to remove exact local exclusion rules and force-stage explicitly selected ignored files, with directory and tracked-file safeguards and CLI tests.
- [x] Implement `single`, `monorepo`, and deterministic smart `atomic` grouping.
- [x] Test ignored and tracked files, nested projects, user edits, manifest/lockfile pairs, localization, and optional source/test pairs.

**Done when:** `check` reports projects and changes consistently and grouping produces stable results for the same selected snapshot.

**Verification:** Type checking, linting, build, and 39 tests passed, including Git discovery, grouping, local exclusions, explicit inclusion of ignored files, tracked-path guards, and linked worktrees. Exclusion writes use a cooperative lock and a pre-replacement comparison; concurrent editors that ignore the lock remain the user's responsibility.

## 4. Snapshot and diff preparation

- [ ] Capture staged or explicitly selected working-tree changes without changing the real index.
- [ ] Bind selected paths, modes, deletions, renames, and content objects to repository and source-state metadata.
- [ ] Implement mandatory secret filtering, configurable exclusions, rename summaries, and bounded diff reduction.
- [ ] Support symbolic links without following them; reject selected submodule changes and sparse checkouts. Test partial staging, untracked files, deletions, renames, binary content, sensitive paths, and large diffs.

**Done when:** prepared AI input reflects only the selected snapshot, preserves mandatory file metadata, and does not expose protected content.

## 5. AI generation and planning

- [ ] Implement provider configuration and adapters, structured output validation, retries, and local-provider fallback.
- [ ] Compose prompts and deterministically format messages for every supported style, detail level, and language.
- [ ] Implement versioned plan persistence, integrity-protected snapshot bindings, and editable review fields.
- [ ] Add incremental `plan` persistence, file-based review, selective regeneration, version history, and progress; ensure planning alone does not apply commits.
- [ ] Test provider failures, malformed responses, output formatting, plan validation, and stale or edited bindings.

**Done when:** a user can generate and review a plan from an isolated test repository using a mock provider.

## 6. Safe plan application

- [ ] Implement complete preflight validation and a read-only `--dry-run`.
- [ ] Construct each commit from its recorded snapshot using a temporary index, without resetting or staging the real index from the working tree.
- [ ] Reconcile committed paths in the real index under Git-compatible locking while preserving unrelated staged and unstaged work.
- [ ] Persist progress and implement fail-closed handling for concurrent changes, hook failures, interruptions, and ambiguous crash recovery.
- [ ] Support unborn branches, optional push, and plan cleanup without replaying successful commits.
- [ ] Remove reconciled entries incrementally and safely rebind remaining plan entries after partial application.
- [ ] Exercise the full failure matrix in [Git safety](git-safety.md) and [testing](testing.md).

**Done when:** integration tests prove commit trees, index state, working-tree preservation, and recovery behavior. Do not enable apply if safe locking or recovery cannot be guaranteed.

## 7. MCP and end-to-end hardening

- [ ] Expose `bitcommit_check`, `bitcommit_exclude`, `bitcommit_plan`, and `bitcommit_apply` through the stdio MCP server using the shared engine.
- [ ] Add the non-interactive `run` pipeline without overwriting existing plans or configuration.
- [ ] Verify tool schemas, protocol-clean stdout, structured errors, explicit apply, and CLI/MCP behavior parity.
- [ ] Complete interactive cancellation, signal handling, diagnostics, documentation examples, and release checks.
- [ ] Run end-to-end tests across CLI and MCP workflows, including failure and partial-success paths.

**Done when:** both interfaces satisfy the same safety and result contracts and the packaged executable runs in a clean environment.
