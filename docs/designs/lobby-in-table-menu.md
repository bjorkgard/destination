# A way to the lobby when a match has ended

## ELI5

When a match of Destination Göteborg is over, you are stuck at the table. The button in the corner opens a menu, but nothing in it leads back to the lobby. The page has no top bar either, because the bar is hidden during a game. The only ways on are to start another game, or to type the address.

We add one row, "Lobby", to that menu. It appears when the match has ended, both against bots and with friends. Pressing it opens the lobby. Nothing else at the table changes.

## Before → after

| Menu when the match has ended                   | Before                                                | After                                                        |
| ----------------------------------------------- | ----------------------------------------------------- | ------------------------------------------------------------ |
| With friends                                    | Since your last move, How to play, Language, New game | Since your last move, How to play, Language, Lobby, New game |
| Against bots                                    | The same, with a line about the game's address        | The same with Lobby above New game                           |
| While a match is being played, and in the guide | No Lobby                                              | No change                                                    |

## Why it matters

The end of a match is when a player wants to see their statistics or choose something else. Today the page offers only more of the same game.

## What caused this work

The owner, 2026-12-27: "When the game Destination has ended there is no way to go to the lobby. Add a link to the lobby under the drop down menu."

On 2026-12-23 the owner chose to have no "Back to lobby" link on the results sheet (T20, d2a). This plan keeps that and uses the menu, as asked.

## Big decisions

1. **When the row shows.** Pick: only when the match has ended, as asked. The other way shows it during a match against bots too, which is safe because the lobby has a Continue link for it. In a room that is playing it would let a player walk away while the others wait, so "Leave game" should stay the only way out there.
2. **Also a link on the results sheet.** Pick: no. The request names the menu, and the earlier decision stands. It would be easier to find there, since nobody has to open a menu first.
3. **Bigger outcome (recommended off):** none is worth it. The request is one missing link.

## Implementation plan

The table's menu has no link to the lobby, and the platform's bar is not shown at the table. The one idea is a menu row that shows when `results` is not null, the same value that already swaps "Leave game" for "New game". No part is added: the menu row, the `lobby()` route function and the word "Lobby" in Swedish all exist. Nothing can be deleted.

Work on a branch, `feat/lobby-in-table-menu`, since `main` takes pull requests only.

1. `resources/js/games/destination-goteborg/components/game/table-menu.test.ts`, first and failing:
    - A room that is over has the rows Since your last move, How to play, Svenska, Lobby, New game, and the Lobby row links to `lobby.url()`.
    - A match against bots that is over has the Lobby row too.
    - A match against bots that is being played has no Lobby row. The existing test of a playing room lists every row, so it already covers that case, and the guide's test does the same.
2. `resources/js/games/destination-goteborg/components/game/table-menu.tsx`: inside the part that the guide does not get, just above "Leave game" or "New game", a `DropdownMenuItem asChild` with `<Link href={lobby()}>{t('Lobby')}</Link>` when `results !== null`. It stands above "New game" because the line about the address belongs to "New game" and must stay right under it.
3. `app/Games/DestinationGoteborg/DestinationGoteborg.php` to 1.17.0, and the entry in the module's `CHANGELOG.md`. The rules require it for every change to a game module, and a new feature is a minor version.
4. `VERSION`, `package.json` and the root `CHANGELOG.md`, when the pull request is made.
5. `graphify update .`

Failures: the link is an ordinary page visit, as "New game" is, so a lost connection behaves as it does there. Guests may open `/lobby`, so the link never leads to a login page. The result sheet makes the board, the piles and the hand inert but not the menu, so the row can be pressed while the results show.

Checks: the menu's tests, `npm run types:check`, `npm run check`, `php artisan games:check-versions`, and a look at the open menu after a finished match at 375 px and desktop width, in light and dark.

Documents: `app/Games/DestinationGoteborg/docs/table-design.md` lists the menu's rows (line 324), so it gets Lobby above New game for a match that has ended, in both kinds of match. The README and the design language do not list the rows and need no change.

### Alternatives

- **A link on the results sheet.** It is easier to see, but it goes against the decision from T20 and is not what was asked.
- **The platform's bar at the table when the match is over.** It would move the whole table at the moment the results land, for one link.
- **The row always there.** See decision 1.

### Trade-offs

A player has to open the menu to find the lobby. The menu gets one row longer when a match is over.

### What can't be undone

Nothing: it is a link. It stores nothing and changes no access, and a revert removes it.

### What's still uncertain

Whether players look in the menu for the way out when the results are in front of them. If they do not, decision 2 is the next step.

## Review record

- F1: fixed: the plan now also updates the list of menu rows in the game's table spec, `table-design.md`.
