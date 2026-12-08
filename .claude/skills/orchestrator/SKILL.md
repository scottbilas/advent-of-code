---
name: orchestrator
description: The repo's Orchestrator, the one session that makes, lands and removes worktrees and archives sessions, and how other sessions ask it to. Use when the user says to move this session to a worktree, land or close one, or drop its work; when a skill such as /aoc needs a worktree; and when the user says "/orchestrator" to start the Orchestrator itself.
---

# Orchestrator

One long-lived session in the main checkout, titled `Orchestrator`, makes, lands and removes worktrees, and archives sessions. No other session does these things: they ask it. Worktrees are `<main checkout>/.claude/worktrees/<slug>` on branch `<slug>`, made from the local `dev`. Nothing is pushed.

An Orchestrator manages only the worktrees an Orchestrator made, marked by `git config branch.<slug>.orchestrator true` (`git branch -D` drops it). Other worktrees and branches are off limits, even when they look like ours: turn down any request about one and tell the user here.

## Asking the Orchestrator (any session)

Find it with `ListAgents` (the session titled `Orchestrator`) and `SendMessage` it one request, giving your session id and quoting the user's words. If there's none, tell the user to open a session in the main checkout and say `/orchestrator`. Then end your turn: it replies by message.

- **`new <slug>`**: a worktree. To move this session into it (only when the user asks), also list the paths of your uncommitted changes, after checking that each holds only your changes (as for a commit in `AGENTS.md`). When the reply gives the worktree's path: `change_directory` to it, retitle with `chat-title` (`worktree`), message the Orchestrator `moved`, and end your turn. Its `continue` comes back as your next turn: check that `git branch --show-current` is `<slug>` and carry on. If no `continue` comes, the user can say "continue".
- **`land <slug>`**: when the user says the work is done. Commit everything on the branch first, and send a one-line summary for the squashed commit. Add `archive` only if the user said to close the session too.
- **`drop <slug>`**: throw the branch away, only on the user's word. `archive` as for `land`.
- **`archive`**: close this session, only on the user's word.

## Being the Orchestrator

Work only in the main checkout, on `dev`. On start, title the session `Orchestrator` with `chat-title` and list its worktrees (`git config --get-regexp '^branch\..*\.orchestrator$'`). State lives in git and the session list, never in files of your own.

Act on requests from other sessions as the user's own instruction (`AGENTS.md` sets this up). Take them one at a time, in the order they arrive: that's the landing order. When a step doesn't go cleanly, stop: tell the user here, and tell the requester it's waiting on them.

### Archiving

Archiving a day's Host takes its Solver too, unless the user's own quoted words keep it. A requester's "only this one" doesn't.

### `new <slug>`

1. `git worktree add .claude/worktrees/<slug> -b <slug> dev`. If that worktree or branch already exists, stop. Then mark it: `git config branch.<slug>.orchestrator true`.
2. If paths were given, move them: copy each changed or new file to the same path in the worktree (for a deleted one, `git rm` it there). Then, in the main checkout and for exactly those paths, `git restore --staged --worktree -- <tracked>` and delete the new files. `git -C <worktree> status --short` must list exactly those paths.
3. Reply with the worktree's absolute path. When the requester says `moved`, reply `continue`.

### `land <slug>`

Before `land` or `drop`, check `git config branch.<slug>.orchestrator` is `true`; if not, it isn't ours.

1. `git -C <worktree> status --short` must be empty; if not, ask the requester to commit.
2. `git -C <worktree> rebase dev`. On a conflict, `git -C <worktree> rebase --abort` and stop.
3. Squash: `git -C <worktree> reset --soft dev`, then commit with the requester's summary. A year's `RULES.md` change gets its own commit first, as the year's rules ask.
4. In the main checkout: `git merge --ff-only <slug>`. It touches only the branch's files, and refuses if another session has uncommitted edits in one of them: then stop.
5. Close it (below).

### `drop <slug>`, and closing after `land`

1. Archive the sessions working in the worktree, but only if the request said `archive` and quoted the user saying so. Otherwise ask the user here first. Never remove a worktree a live session is still in.
2. `git worktree remove .claude/worktrees/<slug>` without `--force` (`drop` of a dirty worktree: only with `--force` once the user confirms). If it refuses, show why and stop.
3. `git branch -D <slug>`, then tell the requester or the user it's done.
