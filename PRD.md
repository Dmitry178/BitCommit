# Product Requirements

## Purpose

BitCommit helps developers turn selected repository changes into meaningful, reviewable Git commits using an AI model. It runs locally and can be used interactively, in automation, or through an MCP client.

## Users and scenarios

- A developer reviews a generated plan before committing selected changes.
- A monorepo maintainer groups changes by project or into deterministic atomic units.
- An automation script generates and applies commits without interactive prompts.
- An MCP client discovers projects, generates plans, and explicitly applies them.

## Scope

- CLI commands `init`, `check`, `exclude`, `include`, `plan`, `apply`, `run`, and `mcp`.
- Explicit local Git exclusions for untracked paths, available through the CLI and MCP without changing `.gitignore`.
- Explicit removal of local Git exclusions and force-staging of selected ignored files through `include`.
- Git-first project discovery, a user-editable project index, and configured exclusions.
- Staged-first selection, explicit selection of all changes, deterministic grouping, incremental editable plans, and selective message regeneration.
- Safe, isolated application of the exact selected content, with dry-run and optional push.
- OpenAI-compatible and Anthropic providers, configurable endpoints, static API keys, and keyless local endpoints.
- Structured generation, configurable commit styles, detail and language, privacy filtering, and bounded diff processing.
- Text and JSON CLI output, stable errors and exit codes, diagnostic logging, and stdio MCP tools.

## Out of scope

- Hosted services, databases, web interfaces, and remote repository management.
- Automatic staging or committing of ignored or explicitly excluded paths.
- Automatic rewriting, amending, or rollback of existing commits.
- Traversal or commits of submodules from their parent repository, and planning or applying changes in sparse checkouts. Symbolic links are supported as links without following their targets.

## Acceptance outcomes

- A user can inspect a plan and apply exactly its selected content without losing unrelated staged or unstaged work.
- CLI and MCP call the same engine and return consistent structured results.
- Sensitive file contents and credentials are not sent to a model or written to logs.
- All operations behave predictably in automation and report actionable failures.
