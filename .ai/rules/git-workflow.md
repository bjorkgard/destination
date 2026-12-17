# Git workflow

Globs: `**`

## Rules

1. Never commit or push directly to `main`. Work on a branch and merge through a pull request.
2. CI (`.github/workflows/tests.yml`) must pass before a pull request is merged.
3. GitHub enforces this with the ruleset `Protect main` (`.github/rulesets/protect-main.json`). The committed git hooks also enforce it locally; see TODOS task "Local main guard". Do not bypass them with `--no-verify`. To change the rules, edit the JSON file and update the live ruleset with `gh api --method PUT`.
4. Commit messages follow Conventional Commits, imperative, at most 72 characters.
