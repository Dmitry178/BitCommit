# Local Git Exclusions

`bitcommit exclude <path...>` and the `bitcommit_exclude` MCP tool add exact paths to Git's repository-local exclude file. They do not change `.gitignore`, BitCommit's `[ignore]` settings, tracked files, the index, or the working tree. Git applies these exclusions to untracked files for all Git operations, not just BitCommit.

For exclusions that apply only to BitCommit while leaving Git behavior unchanged, configure `[ignore].exclude_paths` in `.bitcommit/config.toml` instead; see [discovery and grouping](discovery-and-grouping.md).

## Paths and behavior

- Require at least one existing file or directory. CLI paths are relative to the invocation directory; MCP paths are relative to its specified repository path. Resolve them to repository-root-relative paths, rejecting paths outside the worktree, the root itself, Git metadata, and paths through symbolic links.
- Treat inputs literally, not as user-provided glob patterns. Escape Git ignore metacharacters, leading `#` or `!`, backslashes, and trailing spaces as needed. Anchor each generated rule at the repository root. A directory rule excludes that directory's untracked contents. Reject names that cannot be represented safely as a single Git ignore line, including names containing newlines or NUL.
- Before writing, use Git to check every requested file or directory for tracked entries, including staged additions and tracked descendants. If any are tracked, reject the entire request without changing the exclude file; explain that ignoring does not stop tracking and do not run `git rm --cached`. Untracked files remain untouched.
- Check all inputs before changing anything. Repeating an exact generated rule is a successful no-op; do not duplicate it. Report added paths and paths already present separately. Preserve unrelated existing content and do not interpret or rewrite existing Git ignore rules.
- A rule may be overridden by a higher-precedence Git ignore negation. After writing, verify effectiveness with Git where applicable and report an actionable warning if a requested path is not actually ignored; do not claim an ineffective exclusion succeeded silently.

## Storage and safety

Resolve the actual `info/exclude` location through `git rev-parse --git-path info/exclude`, including linked worktrees and nonstandard Git directories. This file may be shared by linked worktrees; disclose the affected location and shared scope in the result. Never modify a different ignore file.

Preserve existing bytes, comments, line endings, and file permissions. Serialize BitCommit writers using a lock adjacent to the exclude file, refuse existing locks and symbolic links, check for external modifications before replacing the file, and use an atomic same-directory write and rename. Abort if a concurrent modification is detected; clean up only locks and temporary files created by the current operation. External processes that do not honor the lock can still write between the check and rename; users are responsible for avoiding simultaneous edits. If safe handling of the target or its parent directories cannot be established, fail closed. Report errors without exposing unrelated file contents.

`bitcommit include <path...>` removes exact rules matching those produced by `exclude` and force-stages explicitly named ignored, untracked files with `git add -f`. It preserves other rules and reports paths whose exact rule was not found. An identical rule manually added by the user is indistinguishable and is also removed. Require existing regular files; reject directories and symbolic links. Already tracked or staged files are not restaged. Non-ignored untracked files are not staged. Do not modify `.gitignore` or stage unrelated paths.

The local exclude update and Git staging are separate operations. If staging fails after rules have been removed, report the partial outcome and instruct the user to inspect Git status and local exclusions; do not claim the operation was rolled back.

There is no list subcommand. Users can inspect or edit the Git exclude file themselves. Neither command requires `.bitcommit/` initialization.
