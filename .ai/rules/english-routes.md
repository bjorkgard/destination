# English routes

Globs: `routes/**`, `app/Http/**`, `config/fortify.php`, `resources/js/**`

## Rules

1. Every route URI segment is English, lowercase and kebab-case: `/games/destination-goteborg/rooms/{room:code}`, not `/spel/rum/{room:code}`.
2. Route names and route parameters are English too: `games.rooms.show`, `{flight}`.
3. User-facing text is translated through `lang/` and `t()`. URIs are never translated per locale.
4. Game routes live under `/games/{game-slug}/…`. Platform routes (lobby, players, flights, legal, settings, admin) live at the top level.
5. When a public, shareable URI changes (one that may be in links people already sent, such as player profiles and flight links), add a permanent (301) redirect from the old URI and a test for it.
6. Link with Wayfinder (`@/routes`, `@/actions`) or `route()`, never with hard-coded paths, so a URI change touches one file.
