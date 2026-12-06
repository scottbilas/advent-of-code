# Chat title markers

A session title is a **base title** wrapped in **markers** (single glyphs that show a trait of the session
at a glance in the sidebar) and the session's **PR references**.

```
<prefix markers> ♯<primary PR>: <base title> (+ ♯<other PR>, ♯<other PR>) <suffix markers>
```

- Markers are separated from each other and from the rest by one space.
- Each side lists its markers in the order of the table below, never by when they were added.
- A marker is either present or absent: no counts, no variants.
- The PR parts appear only when there are such PRs (below).
- The base title is plain words, never starting or ending with a marker glyph or a PR reference.

Examples: `↳ ✓ ♯53: Chat title marker skill (+ ♯49) ⧖`, `Why is day 7 slow`.

## Markers

| Order | Marker | Glyph | Side | Present when |
|---|---|---|---|---|
| 1 | worktree | `↳` (U+21B3) | prefix | The session works in a linked git worktree. |
| 2 | done | `✓` (U+2713) | prefix | The session's work is finished, declared or inferred (below). |
| 3 | old | `⧖` (U+29D6) | suffix | The session was created more than 14 days ago. |

The app already shows unread activity and whether a PR merged: don't add markers for those.

### worktree

Present when the session's working directory is a linked worktree: `git rev-parse --git-dir` and
`git rev-parse --git-common-dir` differ there. `get_session` "self" may still report the folder the session
started in after `EnterWorktree`, so check the shell's current directory, not that field.

### done

Present when either holds:

- **Declared**: an instruction or the user says the session is done (e.g. its PR was merged by the
  lifecycle in `AGENTS.md`).
- **Inferred**: looking at the last ~3 turns, the user's request was answered or carried out, and nothing
  is left: no question or decision waiting on the user, no unfinished step, no uncommitted changes in a
  worktree, no open (unmerged) PR from this session.

New work after a done marker makes it absent again.

### old

Present when `createdAt` from `get_session` is more than 14 days before today. Creation, not last
activity: the sidebar already sorts by activity, and an old session that's still active is worth noticing.

## PR references

`♯` is the music sharp (U+266F), not `#`: it's lighter in the sidebar.

- **Primary**, `♯N: ` before the base title: the PR the session is working on now, usually the one for
  the branch checked out in its working directory (`gh pr view --json number,state`), else the one the
  app has bound to it (`get_status`). Merged or closed still counts while it's the session's current
  work.
- **Others**, `(+ ♯N, ♯M)` after the base title, in ascending order: other PRs the session has opened or
  worked on (its other bound PRs, and ones it opened, pushed to or reviewed in the conversation). A PR
  only mentioned in passing doesn't count. Keep every PR the current title already lists, including a
  former primary: the title is the only record that outlives a compacted conversation. Drop one only
  when the user says so.

Only PRs in this repo; write the number alone, never a URL or `owner/repo#N`.

## Parsing a title

To find the base title, repeatedly strip a known marker glyph (with or without a trailing U+FE0F) and its
space from either end, and the legacy `done: ` from the front (so `↳ done: Worktree rules` parses to
`Worktree rules`). Then strip a leading `♯N: ` and a trailing `(+ ♯N, ...)`, also with the legacy `#`. Glyphs of retired markers
stay in the strip list so old titles still parse.

Retired glyphs: none yet.

## Adding a marker

Add a row to the table with the next order number, a glyph no other marker uses (a subtle black-and-white
text symbol, not a color emoji, that reads at sidebar size), its side, and a "present when" a quick check of
session metadata, git state or the last few turns can decide. Then a section saying exactly how to decide
it. Insert it wherever it reads best within its side and renumber, except that worktree always comes
first.
