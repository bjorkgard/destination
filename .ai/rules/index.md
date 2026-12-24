# Project rules: Game Room

Read every rule file whose globs cover the paths you touch. Also grep this folder for keywords of your task.

| Rule file                                  | Globs                                                                                                    | Covers                                                                                    |
| ------------------------------------------ | -------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| [design-quality.md](design-quality.md)     | `resources/js/**`, `resources/css/**`, `public/**`, `resources/views/**`                                 | Beauty first, digital-first effects and 3D, the shared table design language              |
| [english-routes.md](english-routes.md)     | `routes/**`, `app/Http/**`, `config/fortify.php`, `resources/js/**`                                      | Route URIs, names and parameters are English                                              |
| [game-modules.md](game-modules.md)         | `app/Games/**`, `resources/js/games/**`, `resources/games/**`, `database/**`, `routes/**`                | One game = one self-contained module, manifest, SemVer, beta access, its own landing page |
| [avatars.md](avatars.md)                   | `app/Avatars/**`, `app/Enums/Avatar.php`, `resources/js/**/avatar*`, `public/avatars/**`, `app/Games/**` | General avatars, max 2 per game                                                           |
| [todos-and-issues.md](todos-and-issues.md) | `TODOS.md`, `**`                                                                                         | TODOS.md is the source of truth; every task has a GitHub issue                            |
| [documentation.md](documentation.md)       | `**`                                                                                                     | README and documents follow the code; the README names published games only               |
| [git-workflow.md](git-workflow.md)         | `**`                                                                                                     | No direct commits or pushes to `main`; pull requests only                                 |
