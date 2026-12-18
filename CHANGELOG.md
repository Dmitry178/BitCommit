# Changelog

## Unreleased

## 0.1.0 Foundation

### Added

- Initialize repository-local BitCommit configuration and discover projects with `bitcommit init`.
- Repair missing configuration examples without overwriting user settings with `init --force`.
- Provide `bitcommit` and `bcm` CLI entry points, help, version, and structured JSON output.
- Add configuration validation, environment overrides, credential masking, and Git repository inspection infrastructure.
- Set up TypeScript, build tooling, automated tests, linting, and deprecated API checks.
- Define the product scope, architecture, specifications, and implementation plan.

## 0.1.1 Discovery and local Git exclusions

### Added

- Discover projects and report repository changes with `check`.
- Add deterministic single, monorepo, and smart atomic grouping.
- Add untracked paths to Git's local exclude file with `exclude`.
- Remove exact local Git exclusion rules with `include`.
- Force-stage explicitly selected ignored files with `include`.

## 0.1.2 Snapshot and diff preparation

### Added

### Current limitations

- `plan`, `apply`, `run`, and the MCP server are not implemented yet.
