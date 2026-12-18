# Discovery and Grouping

Filter Git-enumerated paths for `package.json`, `pyproject.toml`, `go.mod`, `Cargo.toml`, `pom.xml`, `*.csproj`, `composer.json`, `pnpm-workspace.yaml`, `turbo.json`, and `nx.json`. Apply depth and discovery exclusions in memory. Persist repository-relative project paths and inferred scopes in `.bitcommit/index.json`; preserve user-edited scopes and project exclusions across refreshes.

Do not traverse symbolic links or submodules when discovering projects. A command run inside a submodule resolves that submodule as its own repository. Discovery may run under sparse checkout using Git's enumerated paths; missing working-tree files alone are not deletions.

Discovery exclusions affect project detection only: files within excluded projects still roll up to their nearest detected parent or root. `[ignore].exclude_paths` excludes paths from plans and commits; `omit_diff_paths` hides content from AI but retains paths in commits.

Planning exclusion patterns apply independently of Git ignore rules and do not alter the Git index. A pattern without `/`, such as `_*`, matches a file or directory name at any depth; matching directories exclude their descendants. Patterns containing `/` match repository-relative paths and matching directories also exclude descendants. Excluded files are not included in the plan or AI payload; already-staged excluded files remain staged and must be reported as skipped. This is separate from the `exclude` command, which changes Git's local exclude file.

Grouping is deterministic:

- `single`: one group for all selected changes.
- `monorepo`: one group per nearest containing project, plus a root group.
- `atomic`: manifest/lockfile pairs in the same directory first; localization siblings by directory and namespace next; optional matching source/test pairs next; then one group per remaining file. Sort groups by primary path.

## Atomic pairing rules

Pair changed manifests and lockfiles only within the same directory:

| Ecosystem | Manifests | Lockfiles |
| --- | --- | --- |
| Node.js | `package.json` | `package-lock.json`, `pnpm-lock.yaml`, `yarn.lock`, `bun.lock`, `bun.lockb` |
| Rust | `Cargo.toml` | `Cargo.lock` |
| Python | `pyproject.toml`, `requirements.txt`, `Pipfile` | `uv.lock`, `poetry.lock`, `pdm.lock`, `Pipfile.lock` |
| Go | `go.mod` | `go.sum` |
| PHP | `composer.json` | `composer.lock` |
| Ruby | `Gemfile` | `Gemfile.lock` |
| .NET | `*.csproj`, `packages.config` | `packages.lock.json` |

A changed lockfile without a changed matching manifest remains a separate group. Include the manifest diff when eligible, but omit lockfile content.

Recognize localization resources in `locales`, `locale`, `i18n`, `translations`, `lang`, `langs`, `messages`, and `l10n` directory segments, including configured extensions, or by locale suffix such as `messages_ru.properties`. Supported resource forms include JSON, YAML, TOML, PO, POT, FTL, properties, XML, ARB, and `Localizable.strings`. Group two or more siblings by directory and shared namespace; keep singleton locale changes separate. Include one reference locale diff, preferring English and otherwise the first alphabetical file, and list other siblings with an omission reason.

Optional source/test pairing defaults off and recognizes `foo.ts` with `foo.test.ts` or `foo.spec.ts`, `foo.rs` with `foo_test.rs`, `foo.go` with `foo_test.go`, and `foo.py` with `test_foo.py` or `foo_test.py`. Pair only within the same project.
