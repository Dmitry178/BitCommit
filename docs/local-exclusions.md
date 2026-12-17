# Local Git Exclusions

`bitcommit exclude <path...>` and the `bitcommit_exclude` MCP tool add exact paths to Git's repository-local exclude file. They do not change `.gitignore`, BitCommit's `[ignore]` settings, tracked files, the index, or the working tree. Git applies these exclusions to untracked files for all Git operations, not just BitCommit.

## Paths and behavior

- Require at least one existing file or directory. CLI paths are relative to the invocation directory; MCP paths are relative to its specified repository path. Resolve them to repository-root-relative paths, rejecting paths outside the worktree, the root itself, Git metadata, and paths through symbolic links.
- Treat inputs literally, not as user-provided glob patterns. Escape Git ignore metacharacters, leading `#` or `!`, backslashes, and trailing spaces as needed. Anchor each generated rule at the repository root. A directory rule excludes that directory's untracked contents. Reject names that cannot be represented safely as a single Git ignore line, including names containing newlines or NUL.
- Before writing, use Git to check every requested file or directory for tracked entries, including staged additions and tracked descendants. If any are tracked, reject the entire request without changing the exclude file; explain that ignoring does not stop tracking and do not run `git rm --cached`. Untracked files remain untouched.
- Check all inputs before changing anything. Repeating an exact generated rule is a successful no-op; do not duplicate it. Report added paths and paths already present separately. Preserve unrelated existing content and do not interpret or rewrite existing Git ignore rules.
- A rule may be overridden by a higher-precedence Git ignore negation. After writing, verify effectiveness with Git where applicable and report an actionable warning if a requested path is not actually ignored; do not claim an ineffective exclusion succeeded silently.

## Storage and safety

Resolve the actual `info/exclude` location through `git rev-parse --git-path info/exclude`, including linked worktrees and nonstandard Git directories. This file may be shared by linked worktrees; disclose the affected location and shared scope in the result. Never modify a different ignore file.

Preserve existing bytes, comments, line endings, and file permissions. Serialize BitCommit writers using a lock adjacent to the exclude file, refuse existing locks and symbolic links, detect external modifications before replacing the file, and use an atomic same-directory write and rename. Fail without overwriting concurrent changes; clean up only locks and temporary files created by the current operation. If safe handling of the target or its parent directories cannot be established, fail closed. Report errors without exposing unrelated file contents.

The command has no list or remove subcommands. Users can inspect or edit the Git exclude file themselves. It does not require `.bitcommit/` initialization.
