---
name: worktree
description: Make a git worktree for this repo and move the session into it, or start a new session in it. Use whenever a worktree is needed, whoever asks for it — the user ("do this in a worktree"), another skill such as /aoc, or another session's brief. Use it instead of EnterWorktree or the app's use_worktree option.
---

# Making a worktree

Don't use `EnterWorktree` or the app's own worktree option (`use_worktree`):
both pick random names, and after `EnterWorktree` the app still shows the main
checkout as the session's folder.

1. Pick a slug: a short readable name for the work (e.g. `dependabot-combo`),
   used for both the folder and the branch. If the caller gives one (e.g.
   `/aoc`'s `2026-day3`), use it. If the request doesn't say enough to pick a
   good one, ask about the problem first.
2. Retitle the chat with the `chat-title` skill: `worktree` (the session moves
   there at the end of this turn) and `base: <what it's for>`. The caller may
   give the base title.
3. `git fetch origin dev`, then
   `git worktree add --no-track .claude/worktrees/<slug> -b <slug> origin/dev`,
   run from the main checkout (the first line of `git worktree list`). Use
   another base only if the user names one (don't ask), exactly as named;
   fetch it only if it's a remote branch. `--no-track` keeps the branch from tracking `origin/dev`. Its
   first push is `git push -u origin <slug>`. If the worktree already exists
   (e.g. a restarted day), reuse it only if it still has `<slug>` checked out;
   if not, stop and tell the user rather than switching its branch. If only
   the branch `<slug>` exists, ask whether to reopen it
   (`git worktree add .claude/worktrees/<slug> <slug>`) or pick a new slug.
4. `change_directory` with the worktree's absolute path. The session only
   moves there when the turn ends, so stop: report the path, branch and base
   commit, and ask the user to say "continue". Do nothing else this turn.
5. On "continue", check that the session's folder is the worktree and
   `git branch --show-current` is `<slug>`. If not, stop and tell the user
   before doing anything there.

To give the work its own new session instead: do steps 1 and 3 here, then
`start_session` with `cwd` the worktree's absolute path, `use_worktree` false,
and a title starting with the worktree marker `↳ `
(`.claude/skills/chat-title/markers.md`).
