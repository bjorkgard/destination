# TODOS.md and GitHub issues

Globs: `TODOS.md`, `**`

## Rules

1. **`TODOS.md` is the source of truth** for planned work. GitHub issues mirror it so progress is easy to see.
2. **Every task in `TODOS.md` has a GitHub issue**, linked from the task line as `[#N](https://github.com/bjorkgard/destination/issues/N)`. Adding a task means creating its issue in the same change.
3. The issue holds a short description only: one or two sentences, its blockers and a link back to `TODOS.md`. Details, acceptance criteria and decisions stay in `TODOS.md`.
4. When a task is done, tick it in `TODOS.md` (`- [x]`) and close its issue with the pull request (`Closes #N`).
5. A task that cannot start yet lists its blockers in `TODOS.md` (`Blocked by: T07, T11`) and in GitHub as "blocked by" issue relationships. A task blocked by something outside the code (a plan upgrade, a decision, an asset) also gets the `blocked` label.
6. If an issue and `TODOS.md` disagree, `TODOS.md` wins: fix the issue.
