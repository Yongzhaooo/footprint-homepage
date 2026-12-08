# Contributing

Thanks for helping. Bug reports, fixes, new post sources, map improvements and translations
are all welcome. For anything larger than a fix, open an issue first so we can agree on the
shape before you spend time on it.

By contributing you agree that your work is licensed under the
[GNU GPL v3.0 or later](LICENSE), the same as the rest of the project.

## Where things are written

| What | Where | When it changes |
|---|---|---|
| What the project does, the content-directory contract, tool usage | [README.md](README.md) | With the change that alters it |
| Rules for coding agents | [AGENTS.md](AGENTS.md) | When a project-wide rule changes |
| How work moves to `main` | this file | When the workflow changes |
| A worked example of every content field | [example/](example/) | With any content-contract change |
| Bugs, ideas, open questions | GitHub issues | Any time |
| Why a change was made | the commit message and pull request | With the change |

There is no separate changelog, plan or handoff file: the history of `main` and the issues
are the record.

## Branches

- `main` is the only long-lived branch. It is protected: changes arrive through pull
  requests, CI must pass, and history stays linear. Nobody force-pushes it.
- Outside contributors fork the repository and open a pull request from a branch in the
  fork. Maintainers and their agents use a branch in this repository.
- Name a branch after what it does, in lowercase with hyphens: `fix-map-pins-safari`,
  `add-bilibili-source`.
- Push the branch on the day it gets its first commit and open a draft pull request if it is
  not ready; work that only exists locally does not exist for anyone else.
- Keep branches short-lived. If `main` moves on, rebase onto it rather than merging it in.
- A pull request is merged with **squash and merge**, after which the branch is deleted
  (GitHub does this automatically).

## Commits and pull requests

- Subject line in the imperative, capitalised, no trailing period, about 70 characters at
  most: `Close the post dialog on a backdrop click`. The history already uses this form.
- The body says why the change was needed and anything a reviewer cannot see in the diff.
  Credit co-authors, human or AI, with a `Co-Authored-By:` trailer.
- One pull request, one purpose. The squashed commit takes the pull request title, so write
  that title like a commit subject.
- Fill in the pull request template. For a visual change, attach before/after screenshots
  of a desktop and a 390 px wide phone viewport.

## Before you ask for review

1. `npm ci`, then `npm test` (Node.js 22 or later). It checks the text cleaners, builds
   `example/` and confirms that a broken content reference fails the build.
2. For a visual change, `npm run build && npm run serve` and look at the example in both
   languages, on desktop and phone widths.
3. If you changed what a content directory may contain, update the README table, the header
   of `scripts/build.mjs`, `example/` and, when it can fail, `scripts/check.mjs`.

CI runs `npm test` on Node 22 and 24 for every pull request; it has to pass before merge.

## The project's ground rules

[AGENTS.md](AGENTS.md) lists the rules every change must keep, for people as much as for
agents: no personal content or mascot in the engine, the strict self-only CSP, every UI
string in English and Chinese, cache-busting imports, and nothing private in commits.

## Working with coding agents

Agent-written contributions are welcome under the same rules as any other.

- The agent reads `AGENTS.md` and this file before its first change.
- One task, one branch, one writer. Agents do not push to `main`, merge pull requests,
  change repository settings, publish releases, or comment on issues and pull requests
  unless the human they work for asks for that action in this task.
- The agent finishes with a pushed branch and a pull request (draft if unfinished) that
  lists the files changed and the commands it actually ran with their results.
- An agent's passing checks are evidence for review, not approval. A maintainer reviews
  and merges.

## Reporting a security or privacy problem

If you find a way the page or a tool could leak private data (login cookies, exact
locations, private repositories), do not open a public issue: use
[GitHub's private vulnerability reporting](https://github.com/Yongzhaooo/homepage-with-footprint-mascot/security/advisories/new).
