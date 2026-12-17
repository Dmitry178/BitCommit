# Roadmap

1. **Foundation:** package setup, CLI contracts, configuration, result types, error handling, and test infrastructure.
2. **Repository inspection:** Git preflight, Git-first discovery, exclusions, index persistence, and `init`/`check`.
3. **Planning:** snapshot selection, deterministic grouping, safe diff preparation, AI providers, structured messages, and plan persistence.
4. **Application:** stale-plan validation, isolated commits, safe index reconciliation, dry-run, recovery reporting, and optional push.
5. **Interfaces and hardening:** file-based review and regeneration, automation command, stdio MCP tools, end-to-end coverage, documentation, and release validation.

CLI and MCP are both part of the delivered product. Work may proceed in smaller vertical slices, but application must not be enabled before its safety and failure-recovery tests pass.
