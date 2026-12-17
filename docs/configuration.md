# Configuration

Repository configuration is `.bitcommit/config.toml`. Configuration is validated with Zod; invalid values are errors. Precedence is CLI flags, environment variables, repository configuration, then built-in defaults. Never print resolved secret values.

```toml
grouping = "monorepo"
style = "conventional"
detail = "medium"
lang = "en"
auto_push = false

[ai]
provider = "openai"
model = "gpt-4o-mini"
temperature = 0.2
# base_url = "https://example.com/v1"
# api_key_env = "OPENAI_API_KEY"
# api_key = ""

[discovery]
max_depth = 5
excluded_directories = ["dist", "build", "node_modules", "examples", "fixtures", "benchmarks", "vendor", "__mocks__", "testdata"]
ignore_patterns = []

[ignore]
exclude_paths = []
omit_diff_paths = []

[diff]
max_diff_chars = 32000
max_single_file_chars = 6000
enable_map_reduce = false
ignore_diff_patterns = []

[atomic]
group_lockfiles = true
group_i18n = true
group_tests = false
i18n_directories = ["locales", "i18n", "translations", "lang", "messages"]

# [[scopes]]
# path = "services/auth-worker"
# scope = "auth"
```

`BITCOMMIT_API_KEY` overrides provider-specific environment keys (`OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, and `OPENROUTER_API_KEY`); `api_key_env` names an additional environment variable. Resolve the explicitly named environment variable after `BITCOMMIT_API_KEY` and before the provider-specific variable, then fall back to `api_key`. Local providers may omit a key. Custom providers require `base_url`. Scope overrides take precedence over inferred scopes.

The supported non-secret environment overrides are `BITCOMMIT_GROUPING`, `BITCOMMIT_STYLE`, `BITCOMMIT_DETAIL`, `BITCOMMIT_LANG`, `BITCOMMIT_PROVIDER`, `BITCOMMIT_MODEL`, and `BITCOMMIT_BASE_URL`. CLI overrides take precedence when the corresponding option is provided. Invalid effective values are errors.

The generated `.bitcommit/.gitignore` must protect plans, plan bindings, application journals, temporary state, and logs. Because the config can contain a key, ignore `config.toml` by default too; users may deliberately opt into tracking a secret-free configuration. `init --force` must preserve existing values and user content.
