# Diff Preparation and Privacy

Prepare diffs from the selected snapshot, not an unrelated working-tree state. Always list selected paths and status; include change counts where available. Never send or log credentials or raw secret contents. Omit content for `.env` and `.env.*` except `.env.example` and `.env.template`, private keys and certificates (`*.pem`, `*.key`, `*.p12`, `id_rsa*`, `id_ed25519*`), `*credentials*.json`, and `*secret*`. This blocklist cannot be disabled.

Omit content for lockfiles, binary/media files, minified or built artifacts, snapshots, large SVGs, data dumps, and configured omission patterns. Retain their paths and omission reasons. Enable rename detection at 90%; summarize near-identical renames without full hunks.

Built-in lockfiles include `package-lock.json`, `pnpm-lock.yaml`, `yarn.lock`, `bun.lock`, `bun.lockb`, `Cargo.lock`, `uv.lock`, `poetry.lock`, `pdm.lock`, `Pipfile.lock`, `go.sum`, `composer.lock`, `Gemfile.lock`, and `packages.lock.json`. Built artifacts include `*.min.js`, `*.min.css`, `*.bundle.js`, `*.map`, and content under `dist`, `build`, or `.next`. Detect binary changes using Git markers or known media and binary extensions. Omit snapshots, SVG files over 200 lines, and CSV or SQL dumps. Apply `[ignore].omit_diff_paths` and `[diff].ignore_diff_patterns` as additive omission rules.

Budget deterministically: start with three context lines, then retry with one and zero as necessary; allocate remaining space across files with a per-file cap, favoring source, tests, then configuration and documentation. Truncate cleanly and indicate omissions. Default limits are 32,000 total diff characters and 6,000 per file. The complete file summary must be preserved; if mandatory metadata alone cannot fit the configured budget, return an actionable error rather than silently omit paths or exceed the budget.

When truncation is needed, target up to 20% of the budget for the file summary and distribute the remainder proportionally across eligible files, capped per file. Prefer hunk boundaries and report omitted line counts when available. Expose compression level, included and omitted file counts, skip reasons, and estimated token usage in diagnostic metadata without logging diff contents.

For `detailed` messages only, optional map-reduce may summarize groups exceeding twice the budget with more than 20 eligible files, with at most four concurrent map calls. All stages obey the same privacy rules.
