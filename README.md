# BitCommit

BitCommit is a local TypeScript utility for generating and applying Git commits with an AI provider. It offers both a command-line interface and a stdio MCP server. The project is under development; `init` is available, while the other commands are not implemented yet.

The intended workflow is:

1. `npx bitcommit init` creates repository-local settings and discovers projects.
2. `npx bitcommit check` refreshes the project index and summarizes changes.
3. `npx bitcommit plan` generates a reviewable commit plan.
4. `npx bitcommit apply` validates and applies that plan.
5. `npx bitcommit mcp` exposes the same core operations to an MCP client.

The installed package also provides the `bcm` executable as an alias.

For non-interactive automation, `npx bitcommit run` initializes as needed, checks the repository, generates a plan, and applies it.

See [PRD.md](PRD.md) for scope, [ARCHITECTURE.md](ARCHITECTURE.md) for design, [ROADMAP.md](ROADMAP.md) for delivery order, [implementation_plan.md](docs/implementation_plan.md) for implementation stages, and [the specifications](docs/README.md) for the contracts.

Licensed under the [MIT License](LICENSE).

## Development

Use Node.js 22.12.0 or later. Run `npm install` to install dependencies and `npm run check` to type-check, reject deprecated API usage, lint, test, and build. Individual commands are `npm run typecheck`, `npm run check:deprecated`, `npm run lint`, `npm test`, and `npm run build`.
