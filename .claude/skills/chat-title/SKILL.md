---
name: chat-title
description: Update this session's title with the trait markers and PR references in markers.md (worktree, done, old, ♯PR, ...), and on the user's request reconsider the title's words. Use when the user says "fix this chat name", "update the title", "mark this chat done" or similar, and wherever instructions say to set or mark the session title.
---

# Chat title

Sets this session's title to its base title wrapped in the markers and PR references defined in
[markers.md](markers.md). Read that file first: it is the definition of every marker and of the title
format.

Arguments (all optional):

- marker names to declare present, e.g. `done`;
- `base: <words>` to set the base title, e.g. `base: 2026 Day 3 Orchestrator`;
- `pr: <N>` to set the primary PR, e.g. right after opening it.

## Steps

1. `get_session` "self": the current title, `createdAt` and `prNumber`.
2. Parse the current title into its base title and the PRs it lists (markers.md, "Parsing a title").
3. Decide each marker and the PR references as markers.md says: declared by an argument, otherwise
   checked. Do the checks in one go (one shell call for the git and `gh` ones); this should take seconds.
4. Choose the base title:
   - From a `base:` argument, if given.
   - If the user asked for this directly (not another instruction), ask yourself whether the session's
     purpose has moved on from the base title. If it clearly has, propose a new one in a few words and
     use it; if it's close enough, keep it: the user may be relying on the old name to find the session.
   - Otherwise keep it unchanged.
5. Render the title (markers.md) and, if it differs from the current one, `set_session_title` "self".
   The app may ask the user to approve it.
6. Say the new title in one line, naming any marker you inferred rather than were told (e.g. "done:
   inferred, nothing left open").
