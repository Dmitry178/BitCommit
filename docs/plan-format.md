# Plan Format

`.bitcommit/plan.json` is a reviewable, versioned JSON document. Its exact fields and examples, and those of the associated binding and journal, are defined in [data contracts](data-contracts.md). Zod validates syntax and semantics before application.

The separate binding records each selected path, including both sides of renames, its selection source, content object ID and file mode or deletion, plus index and source-state fingerprints. Cross-check plan membership against the binding, not a fingerprint supplied solely by the editable plan. This detects accidental plan edits; local state is not a security boundary against a user who deliberately edits both files.

Users may edit titles, bodies, `apply`, and optional feedback. They may not edit IDs, versions, history, snapshot metadata, change or move files between entries, or add files. Pending entries may have no title; an entry marked `apply: true` must have a valid generated message. Reject unknown schema versions, invalid approved messages, duplicate IDs or paths, missing objects, excluded or unsafe paths, changed HEAD or relevant source state, and incompatible progress. Deleted files are valid when represented as deletions and need not exist in the working tree.

Persist generation incrementally and application progress according to [Git safety](git-safety.md). Remove successfully reconciled entries while retaining unapproved entries; safely rebind the remainder before reuse. On ambiguous state, stop and require explicit recovery; never assume a commit failed or repeat it. Archive or remove the plan and binding only when no entries remain; a push failure must not make completed entries replayable.
