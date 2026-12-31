# Avatars

Globs: `app/Avatars/**`, `lang/sv/avatars.php`, `resources/js/**/avatar*`, `resources/js/**/avatars/**`, `public/avatars/**`, `app/Games/**`

## Rules

1. Avatars are platform-wide. The general set is neutral board-game themed (for example meeples, dice, pawns, cards) and belongs to no single game.
2. **Each game may contribute at most 2 avatars.** They are declared in the game's manifest and their art lives in the game's module folder (rule 6). A test fails when a manifest declares more than 2.
3. A contributed avatar is available to every player, in every game, once its game is visible to them. Avatars of a beta game are only offered to users with beta access, and those of a game in closed beta only to admins.
4. An avatar key is namespaced: `general/<name>` or `<game-slug>/<name>`. Keys are permanent: a retired avatar keeps its key and falls back to the player's initial.
5. Avatar art follows `design-quality.md`: original, readable at 32 px, works on light and dark backgrounds.
6. **An avatar's key is its file's place.** `general/<name>` is `resources/js/components/players/avatars/<name>.svg`, and `<game-slug>/<name>` is `resources/js/games/<game-slug>/avatars/<name>.svg`. `PlayerAvatar` finds the file by the key, so no page names an avatar.
7. **A game in beta or closed beta has no avatar files.** Built files are public, so a picture would announce the game. Those who may play it see the letter until the pull request that releases the game adds the files. `tests/Feature/AvatarArtTest.php` checks this, and that every other avatar has its file. The exception is a released game that the owner has taken back to beta or closed beta (rule 4 of `game-modules.md`). `AvatarArtTest` passes for such a game only because `tests/TestCase.php` binds its public manifest.
