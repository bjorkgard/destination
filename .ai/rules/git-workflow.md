# Git workflow

Globs: `**`

## Rules

1. Never commit or push directly to `main`. Work on a branch and merge through a pull request.
2. CI (`.github/workflows/tests.yml`) must pass before a pull request is merged.
3. GitHub cannot enforce this on the current plan (a private repository on GitHub Free has no branch protection or rulesets). The committed git hooks enforce it locally; see TODOS task "Local main guard". Do not bypass them with `--no-verify`.
4. Commit messages follow Conventional Commits, imperative, at most 72 characters.
