# Git Safety

## Repository access

Use Git argument arrays without a shell. Resolve the repository root and actual Git directory, including linked worktrees. Discover files with `git ls-files -z --cached --others --exclude-standard` and status with `git status --porcelain=v1 -z -uall`; parse NUL-delimited paths, not quoted output. Do not recursively enumerate the filesystem or implement Git ignore parsing.

Before plan or apply, reject repositories with an ongoing merge, rebase, cherry-pick, revert, bisect, or unmerged index entries. Warn on detached HEAD and reject push in that state. Apply rejects paths outside the repository, Git metadata, directories, duplicates across enabled entries, ignored untracked paths, and configured exclusions. Tracked files remain eligible even if a later ignore rule matches them.

## Special Git entries

- **Symbolic links:** Support symlinks as Git mode `120000` entries. Snapshot and commit the link target text as the blob content, never the contents of the referenced file. Inspect working-tree links without following them, including dangling links and links pointing outside the repository. Never traverse a symlink during project discovery or path validation. Apply the same sensitive-path filtering and logging restrictions to link diffs as to other files. Reject an entry if its type or content cannot be captured safely on the current platform.
- **Submodules:** Do not traverse or modify submodules from the parent repository. Reject a selected submodule change, including gitlink additions, removals, renames, and pointer updates (Git mode `160000`), before generation or application. An unselected submodule must not block unrelated changes. Running BitCommit from within a submodule treats it as an independent repository.
- **Sparse checkout:** Reject `plan`, `apply`, and `run` when sparse checkout is enabled, before snapshotting or modifying Git state. Report an actionable error; do not treat absent sparse paths as deletions. `init` and `check` may operate using Git enumeration and must not infer that a path is deleted merely because it is absent from the working tree. Recheck this condition before applying an existing plan.

## Snapshot selection

For staged selection, capture the index entries, modes, object IDs, and deletions relative to HEAD; do not read unstaged content for those paths. For explicit working-tree selection, snapshot the selected tracked and untracked content without altering the real index. Treat rename as its old and new paths, and preserve modes and deletions. Store immutable content as Git objects and bind the plan to the base HEAD and the relevant source state. Fail closed on unsupported or unrepresentable entries rather than silently changing content.

An unborn branch uses the empty tree as its base and records that HEAD has no commit. Apply must confirm the branch is still unborn before creating its first commit. A dry run must not write objects, indexes, refs, or other Git state.

## Isolated application

Never run `git reset` on the real index or `git add` from the working tree to apply a plan. The exact plan, binding, journal, and result formats are defined in [data contracts](data-contracts.md).

### Locks and durable records

Serialize BitCommit operations that write plan or apply state with an exclusive worktree-local lock under `.bitcommit/`. Resolve the actual worktree-specific Git index with `git rev-parse --git-path index`, not by assuming `.git/index`. Acquire its adjacent `index.lock` with exclusive creation, as Git does; never steal or delete an existing lock. Capture and compare the full index bytes, including existence, against the expected fingerprint only after acquiring the lock. Fail closed if the index format or extensions cannot be preserved safely.

Write bindings and journal checkpoints by writing a temporary file in the same directory, flushing the file, atomically renaming it, and flushing the directory where supported. Failure to establish the required durability is an error. The journal must be durable before any associated irreversible step. A lock surviving a crash is not automatically removed: report its path and require the user to verify that no owning process is active before removing it.

### Per-entry protocol

1. Before the first commit, validate the entire plan and binding, approved paths, object availability, preflight conditions, HEAD, selected source state, and expected real index. Freeze approved entries and messages in the journal. Recheck HEAD and the expected index before every entry. Reject external plan changes after application starts.
2. Build a temporary index from the expected HEAD tree, or the empty tree on an unborn branch. Apply only the entry's bound object IDs, modes, and deletions. Compute its expected tree. A commit whose tree equals its parent is an error; do not silently skip it.
3. Acquire `index.lock`, reread and compare the real index fingerprint, and verify HEAD and preflight conditions again. Construct a candidate reconciled index from the locked snapshot in a separate temporary index: change only this entry's paths to their expected committed state, leaving all other index entries and extensions intact. Verify the candidate semantically and preserve index metadata. If this cannot be guaranteed, abort before committing.
4. Persist a `prepared` journal checkpoint containing the entry, expected parent and ref, expected tree, pre- and post-reconciliation index fingerprints, and frozen message. Flush it before invoking Git. Keep `index.lock` held while running `git commit` with the commit's temporary index. Hooks receive that index and can fail; hooks that attempt to update the real index can encounter its lock. Hook side effects outside BitCommit's control are not rolled back.
5. After Git returns, inspect the actual HEAD and commit, including parent and tree. A failed command does not prove that no commit was created. If HEAD did not change, record the failure and leave the real index untouched. If HEAD changed unexpectedly, or the resulting parent or tree differs from the prepared values, do not reconcile or continue: persist an ambiguous state and require recovery. This also covers hooks that modify the commit index or the ref. Do not claim that a matching tree alone proves a commit was created by BitCommit after a crash.
6. For a verified successful commit, durably record its object ID as `committed`. Write the prepared candidate index to the held `index.lock`, flush it, and atomically rename it over the real index; flush its directory where supported. This makes the selected committed paths clean in the index while retaining unrelated staged entries. It never writes working-tree files. Record `reconciled` durably before processing the next entry.
7. After recording each `reconciled` checkpoint, atomically remove its entry from the working plan; retain its binding until finalization. Record that plan update in the journal. A crash between journal and plan updates requires recovery and never permits replay. Once all approved entries are reconciled, validate remaining bound snapshots and source state against the new HEAD and index, excluding paths just committed. If valid, durably record the new HEAD and index fingerprint and atomically update the binding to contain only remaining entries. Journal the finalization so a crash between plan and binding updates blocks further operations and requires recovery. If validation or rebinding fails, preserve remaining entries and binding, mark recovery required, and stop.
8. Durably mark the operation complete before archiving the journal. If no entries remain, archive or remove the plan and binding; otherwise keep them for review or regeneration. Release locks and clean up temporary files after completion or a safe failure. Push is a separate final action; its failure cannot make the plan replayable.

### Interrupted operations and recovery

On startup, inspect the journal before allowing any operation that could replace the plan or modify Git. An unfinished or ambiguous journal blocks `plan` and `apply`, including auto mode. Read-only inspection and dry-run may report the state but must not repair it.

- If `prepared` was persisted but no `committed` checkpoint exists, do not infer ownership of a changed HEAD from its tree, parent, reflog, or message. If HEAD is unchanged, verify index and source state and report that retry is possible only after explicit user recovery. If HEAD changed, report the expected and observed refs, parent and tree and require manual inspection.
- If `committed` exists but `reconciled` does not, compare the current real index to both recorded fingerprints. A match with the before state indicates reconciliation has not completed; a match with the after state indicates it may have completed. Any other state is a conflict. In all cases stop and report the recorded commit, fingerprints, and precise next steps; never automatically overwrite an index or recreate a commit.
- If `reconciled` exists, report completed and pending entries; do not automatically resume a partially applied plan.

Recovery is an explicit manual procedure: inspect the reported commit, `git status`, and index, resolve any discrepancy without discarding changes, then archive the journal and plan only after verifying the intended history and index. Generate a fresh plan for remaining changes. Do not prescribe `git reset` or automatically remove lock files. A separate recovery command is not part of this contract.

Integration tests must exercise every checkpoint, lock contention, concurrent ref and index changes, hooks, signals, and crash recovery before apply is enabled. If atomicity or durability cannot be guaranteed on a platform, fail closed.

## Write boundary

BitCommit writes its state only inside `.bitcommit/`, plus temporary files for Git indexes and editor use. The explicit `exclude` and `include` operations may additionally update Git's resolved local `info/exclude` file and use an adjacent lock and temporary file as specified in [local Git exclusions](local-exclusions.md). The explicit `include` operation may also stage selected ignored files via Git. Git may update its own objects, refs, index and hook-related state. BitCommit must not otherwise modify working-tree files. Git hooks are user-controlled processes and their side effects cannot be guaranteed by BitCommit; report hook failures without claiming rollback of their effects.
