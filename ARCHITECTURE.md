# Architecture

BitCommit is a local Node.js >= 22.12.0 application, written in strict ESM TypeScript. The CLI and stdio MCP server are adapters over a shared engine; neither adapter owns Git or AI business logic.

## Components

- **Adapters:** Commander-based CLI, optional terminal prompts, JSON output, and MCP tools.
- **Engine:** orchestrates initialization, discovery, planning, application, and result reporting.
- **Configuration and state:** validated TOML settings and repository-local `.bitcommit/` state.
- **Git:** native Git subprocesses for discovery, status, snapshotting, and safe application.
- **Discovery and grouping:** Git-enumerated project markers, user-maintained scopes, exclusions, and deterministic grouping.
- **Diff preparation:** privacy filtering, metadata, compression, and budgeting.
- **AI:** provider adapters, structured response validation, prompt composition, and deterministic message formatting.

## Data flow

`init/check → project index → selected Git snapshot → groups → filtered diffs → AI messages → plan → validation → isolated commits`.

The plan binds messages and file selections to a specific Git snapshot. Applying it never resets the user's index or stages working-tree content implicitly. Temporary indexes isolate commit construction; the real index is reconciled safely after each successful commit. See [Git safety](docs/git-safety.md) and [plan format](docs/plan-format.md).

## Boundaries

Git is the authority for repository enumeration and ignore rules. Application state is restricted to `.bitcommit/` and temporary files needed for Git operations; Git itself updates its repository data. AI providers receive only filtered data. The specifications in `docs/` define the behavior.
