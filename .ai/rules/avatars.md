# Avatars

Globs: `app/Avatars/**`, `app/Enums/Avatar.php`, `resources/js/**/avatar*`, `public/avatars/**`, `app/Games/**`

## Rules

1. Avatars are platform-wide. The general set is neutral board-game themed (for example meeples, dice, pawns, cards) and belongs to no single game.
2. **Each game may contribute at most 2 avatars.** They are declared in the game's manifest and their art lives in the game's module folder. A test fails when a manifest declares more than 2.
3. A contributed avatar is available to every player, in every game, once its game is visible to them. Avatars of a beta game are only offered to users with beta access.
4. An avatar key is namespaced: `general/<name>` or `<game-slug>/<name>`. Keys are permanent: a retired avatar keeps its key and falls back to the player's initial.
5. Avatar art follows `design-quality.md`: original, readable at 32 px, works on light and dark backgrounds.
