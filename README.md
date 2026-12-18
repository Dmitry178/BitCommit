# BitCommit

BitCommit is a local TypeScript utility for generating and applying Git commits with an AI provider. It offers both a command-line interface and a stdio MCP server. The project is under development; `init`, `check`, `exclude`, and `include` are available, while `plan`, `apply`, `run`, and the MCP server are not implemented yet.

The intended workflow is:

1. `npx bitcommit init` creates repository-local settings and discovers projects.
2. `npx bitcommit check` refreshes the project index and summarizes changes.
3. `npx bitcommit plan` generates a reviewable commit plan.
4. `npx bitcommit apply` validates and applies that plan.
5. `npx bitcommit mcp` exposes the same core operations to an MCP client.

The installed package also provides the `bcm` executable as an alias.

For non-interactive automation, `npx bitcommit run` initializes as needed, checks the repository, generates a plan, and applies it.

## Exclusions

Use `exclude` to add untracked paths to Git's local exclude file without changing `.gitignore`:

```sh
bcm exclude local-notes.txt
```

Git exclusions apply to all Git operations in the repository. They do not stop tracking files already tracked by Git.

Use `include` to remove a matching local exclusion and force-stage an explicitly selected ignored file, including one ignored by `.gitignore`:

```sh
bcm include .depagent/config.toml
```

The command accepts existing regular files only, not directories or symbolic links. It does not restage already tracked files, stage unrelated files, or modify `.gitignore`. Exclusion removal and staging are separate operations; if staging fails, the command reports that local rules may already have changed.

To exclude files only from BitCommit's planning and commits while leaving Git behavior unchanged, configure paths or glob patterns in `.bitcommit/config.toml`:

```toml
[ignore]
exclude_paths = ["scratch/**", "*.draft.md"]
```

Planning and committing are not implemented yet.

See [PRD.md](PRD.md) for scope, [ARCHITECTURE.md](ARCHITECTURE.md) for design, [ROADMAP.md](ROADMAP.md) for delivery order, [implementation_plan.md](docs/implementation_plan.md) for implementation stages, the [documentation index](docs/README.md) for the contracts, and [CHANGELOG.md](CHANGELOG.md) for release history.

Licensed under the [MIT License](LICENSE).

## Development

Use Node.js 22.12.0 or later. Run `npm install` to install dependencies and `npm run check` to type-check, reject deprecated API usage, lint, test, and build. Individual commands are `npm run typecheck`, `npm run check:deprecated`, `npm run lint`, `npm test`, and `npm run build`.
