# Product Workflows

All commands resolve the repository root from the current directory. Repository state lives under `.bitcommit/`.

## Init and check

`init` creates the state directory, protective `.gitignore`, commented `config.toml`, and an initial project index. It tells the user to review settings. `--force` repairs missing defaults without overwriting user settings. `check [path]` discovers projects within the requested repository-relative subtree, updates the index without discarding user scope overrides or exclusions, and summarizes staged and unstaged changes by project.

`check` also reports the effective configured grouping mode. Text output includes a short explanation of that mode; structured output exposes it as `grouping`. This describes the configured default, not an already generated commit plan.

## Plan

By default, select staged changes only. If none are staged, an interactive terminal may offer selection of working-tree changes; non-interactive use requires `--all` to select tracked and untracked changes. When staged changes exist, `--all` does not expand the selection. Selection never mutates the real Git index.

Group the selected snapshot and create `.bitcommit/plan.json` with one pending entry per group before the first AI request. Prepare filtered diffs and generate messages, atomically saving each completed entry as soon as it is ready. `plan` never applies commits. The user reviews and edits the file directly; there is no interactive commit-review menu.

Each successfully generated entry has `apply: true` and `version: 1`. The user may edit the message, or request regeneration by deleting `apply` or setting it to false. An optional `feedback` field can explain what to change.

If a plan already exists, `plan` never replaces it or silently changes its selection. Validate the existing binding and process only pending entries and entries without `apply: true`. Preserve approved entries and their manual edits. For regeneration, include earlier rejected messages and any feedback in the prompt; preserve the rejected message in history, increment its version, and set `apply: true` only after successful generation. Clear consumed feedback. Save each result atomically; failures leave that entry eligible for retry and never discard completed entries. Report regenerated IDs and versions. If every entry is approved, report that there is nothing to regenerate and suggest `apply`; do not call the model or alter the plan.

An interrupted initial generation can be resumed the same way: pending entries are never applicable and do not have a generated version. A fresh plan is created only when no plan exists; changing the selection requires the user to explicitly remove or archive the existing plan and its binding when no application is in progress. Never automatically discard it.

When several projects are discovered, an interactive grouping picker may recommend `monorepo`. Configuration and explicit flags take precedence over suggestions. A user can select individual unstaged files interactively when no staged changes exist; only selected paths enter the snapshot.

## Apply

Validate the plan, repository state, snapshot, paths, and all approved entries before creating commits. A dry run performs validation and reports intended per-entry index and commit operations without modifying Git state. Apply only entries with `apply: true` in order using [Git safety](git-safety.md). Remove each successfully committed and reconciled entry from the working plan; retain all other entries. If entries remain, verify and rebind them to the new HEAD and index before permitting further planning or application. If rebinding cannot be proven safe, retain the plan and fail closed with recovery instructions. Once no entries remain, archive or remove the plan and binding. Push only when requested or configured and after the selected commits succeed; report push failure separately.

## Run

`run` is a non-interactive automation pipeline: initialize only if necessary without overwriting existing configuration, discover projects, create a fresh plan, then apply it. Never prompt; use configuration and flags. Existing plans or unresolved journals block `run`, so it cannot silently regenerate, approve, or apply a user's review work. A check with no projects does not prevent root-only planning. Without staged changes, require explicit `--all` to include eligible working-tree changes; otherwise return the no-changes result. Abort on any error or incomplete generation. Do not push unless requested or configured.

## Interface rules

No prompts are permitted in JSON output, non-interactive execution, or MCP. Each interface uses the same engine, validation and structured operation result. MCP apply is an explicit tool invocation, never an implicit effect of planning.
