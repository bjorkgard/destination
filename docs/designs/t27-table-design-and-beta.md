# Table design for Destination Göteborg, and the game in beta

Task T27, issue [#28](https://github.com/bjorkgard/destination/issues/28). Branch `feat/table-design-spec`.

## ELI5

The game screen looks like a dashboard today: a map, a white side panel and tabs. It should look like a board game on a table.

Issue #28 is the drawing before the building. We write one document that says where everything lies on the table, on a computer and on a phone, and what the board shows at all times. No game screen changes in this task. T28 to T34 build from the document.

You also asked for the game to be beta. That is a real lock, not a label: only signed-in people you have given beta access can see or play it. Everyone else, guests included, gets "page not found". The site is behind its password today, so few people should notice.

Beta also answers an open question in T35: how to show the redesign to a few people before everyone.

## Before → after

|                         | Before                                                             | After                                                                                           |
| ----------------------- | ------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------- |
| Look of the game screen | Rules for all games exist. Nothing says where this game's parts go | One spec with every part placed, for wide screens, phones and a phone on its side               |
| What the board shows    | Everything at once, or nothing under 75% zoom                      | A decided list: always, in detail, or when picked                                               |
| Who can play            | Everyone past the site password, guests too                        | Signed-in accounts with beta access                                                             |
| Start page              | Shows the game's box                                               | Shows no games. "Play as guest" leads to a lobby that says there are no games to play right now |
| Game version            | 1.6.0                                                              | 1.7.0                                                                                           |

## Why it matters

Six building tasks wait for this document (T28, T29, T32 and T33 directly; T30 and T34 after them). Without it each one would decide the layout again. With the game in beta, those tasks can be merged one by one while the screen is half old and half new, and only testers see it.

## What caused this work

T27 is next in `TODOS.md`: its only blocker, T14 (the design language), is done. The beta change is your request of today.

## Big decisions

1. **Make the game real beta now, in this pull request.** Pick: yes, as you asked. It breaks one written rule, "a released game does not go back to beta", so the rule gets an exception that only the owner can use. Cost while it lasts: guests cannot play, and shared flights, invitation links and running matches answer 404 to people without access. The other ways are a visible "Beta" label with the game open to all, or waiting until T33 changes the screen.
2. **Leave the public traces of the game as they are.** Pick: yes. The rules say a beta game has no public lid picture, no avatar pictures and no place in the README, so that nothing announces it. This game is already announced, so removing them hides nothing and must be undone at release. The README gets a short note that the game is in closed beta. The other way is to strip all of it now.
3. **Keep the small line number or vehicle sign on every free route.** Pick: yes. `TODOS.md` says to move the line badge to hover, but T29 and the design language say colour must never be the only signal, and that badge is the only other signal. Points, "parallel route" and the full details still move to the picked route.
4. **Print the score track on the board's edge on wide screens only.** Pick: yes. Around a phone board each of about 100 spaces would be 11 px or less. On a phone the score stands on each seat, as the design language already says. The score stands on the seats on wide screens too.
5. **Bigger outcome (recommended off): a playable draft of the new table at `/dev`, with a real five-player position, for you to try on a phone before T28 starts.** It would show layout mistakes that a document cannot. It takes a new preview page of roughly the size of today's `dev/table`, and most of it would be thrown away in T33.

## Implementation plan

The problem: the design language gives rules for every game, but nobody has placed this game's parts, and the map has tight places that the rules do not know about. The one idea: a short spec that only decides what is particular to this game, and links to the design language for the rest. Added: one spec, one changed line for beta, one small test class that keeps the existing tests running as if the game were public. Nothing can be deleted yet; the old panels go in T33.

### Part A: the table design spec

New file `app/Games/DestinationGoteborg/docs/table-design.md`. It has these sections, with these decisions:

1. **What this spec decides.** It points at `docs/design/design-language.md` sections 1 to 12 and never repeats them. If they disagree, the design language wins.
2. **Where every part of today's screen goes.** One table with a row for each part in `resources/js/games/destination-goteborg/components/game/`, so that T33 drops nothing:

    | Today                          | On the table                                                                                                         |
    | ------------------------------ | -------------------------------------------------------------------------------------------------------------------- |
    | `game-header`                  | Status line, with the menu button. The bar is gone                                                                   |
    | `players` (list)               | Seats: along the top on wide screens, one row of five on a phone                                                     |
    | `board`                        | Centre, with the printed edge                                                                                        |
    | `draw-panel`                   | Two decks and five open cards: right of the board from 1024 px, under it from 640 px, a row of seven on a phone      |
    | `hand`                         | Fan at the bottom edge. On a phone it scrolls sideways                                                               |
    | `trips-panel`                  | Your tickets, a small stack at the left end of the hand. Pressed, they open as a sheet                               |
    | `trip-chooser`                 | Tickets laid out on the table with the slip, also for the first choice                                               |
    | `routes-panel`                 | The slip for a picked route, and "Routes": a sheet with the list, which is the way in for keyboard and screen reader |
    | `players` (event log), `recap` | "Since your last move" as a sheet from the menu, and short notes on the status line                                  |
    | `results-panel`, `your-flight` | The result sheet in the centre, lamp on it                                                                           |
    | `coach`, `guide-links`         | The guide's card beside the thing it talks about, never over it                                                      |
    | `leave-game`                   | In the menu                                                                                                          |
    | `announcements`                | Unchanged, not visible                                                                                               |
    | `panel-tabs`                   | Gone                                                                                                                 |

3. **Wide layout**, with a drawing and sizes at 1440 × 900: margin 24, seats 64 high, gaps 16, and 132 px of the hand visible (cards 120 × 168). That leaves 648 px for the board. With a printed edge of 28 board units on each side the board is 1256 × 856 units, so it fits whole at 0.757, just above the 0.75 where names appear. On lower windows, such as a laptop with browser bars, it does not fit at that size: the board then fills the width and scrolls up and down, as `board.tsx` does today, and the score track moves with it.
4. **Between 640 and 1023 px**, and **a phone on its side**: drawings that follow section 7 of the design language, with this game's parts named.
5. **Phone layout**, with a drawing and a height budget at 360 × 640: status 44, seats 44, piles 44, hand 100, gaps 40, which leaves 368 px for the board (the rule is at least 45%, 288 px). The board opens in the overview, where 39 of the 86 routes have steps shorter than 10 px, so claiming always happens in the detail view.
6. **Information audit.** What the board shows, by view:

    | Information                                           | Overview (under 0.75)                                         | Detail                                                                                                                  | Picked              |
    | ----------------------------------------------------- | ------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- | ------------------- |
    | Colour of the route                                   | Yes                                                           | Yes                                                                                                                     | Yes                 |
    | Line number or vehicle sign                           | No, too small. The detail view and the list of routes have it | Yes, one per free route                                                                                                 | Large, on the slip  |
    | Length as steps                                       | Yes                                                           | Yes                                                                                                                     | Also as a number    |
    | Owner: colour and marker                              | Yes                                                           | Yes, with the pattern                                                                                                   | Name                |
    | Which routes you can claim now                        | Yes                                                           | Yes                                                                                                                     |                     |
    | Your trips' end stations                              | Pins                                                          | Pins and names                                                                                                          | Names on the ticket |
    | Station names                                         | No                                                            | Yes. The 16 stations closer than 85 units to another show theirs from scale 1, or when they are on your trips or picked | Yes                 |
    | Points, parallel route and its rule, what to pay with | No                                                            | No                                                                                                                      | Yes                 |

7. **Routes on the board**: the measurements T28 to T30 must keep.
    - The shortest step is 19.4 units (Saltholmen to Kungssten), which is 14.6 px at 0.75. Pieces must work at that length.
    - Parallel routes lie 14 units apart in the detail view. A step of 10 units with a casing of 2 px on each side needs 11.5 px at 0.75, and there are 10.5. So the distance grows to 20 units, the value the overview has today.
    - The two closest stations are 63 units apart. The spec names the places where badge, marker and name compete, and what gives way: name first, then badge. An owner's marker never does.
8. **The lamp in this game.** Which object carries which `data-lamp` name for each row of "The lamp through a game".
9. **The four parts that the design language leaves to T27**: the slip, the status line, the edge marker with "Show move", and the list of routes. Place, size, what they say in English and Swedish, and how they behave when the content is long.
10. **States.** Empty hand, no trips, empty decks, open cards that cannot be taken, first load, connection lost, move refused, move not confirmed, a player away, last round, game over. Each says what lies where. The rules for how they look are in section 9 of the design language.
11. **Keyboard and screen reader.** The order of the groups and which part of today's screen each replaces.
12. **What each later task takes from here** (T28 to T34), and **what comes from other games**: the arrangement of a table is common to train games. Board, artwork, names and wording are our own.

**How the drawings are checked.** Before the numbers are written down, they are laid out in a throwaway HTML page in the scratch folder, with real stations and routes from `resources/maps/goteborg.json`, five seats, a full hand and one picked route. It is captured at 360 × 640, 640 × 360, 768 × 1024 and 1440 × 900 and looked at blurred and in grey (the squint test). Numbers that fail are changed in the spec. The page is not committed. Animations, real artwork and 60 frames a second are not tested here; T28 to T34 do that.

### Part B: the game in beta

1. `app/Games/DestinationGoteborg/DestinationGoteborg.php`: `isBeta()` returns true, `version()` returns `1.7.0`.
2. `app/Games/DestinationGoteborg/CHANGELOG.md`: 1.7.0, with the beta change and the spec. One version bump covers both parts, since any file in the module needs one.
3. Tests. Measured today on a copy: the change alone breaks 355 of 1,454 PHP tests, because most of them play the game as a guest. With one shared binding in `setUp()`, 3 break.
    - New `tests/Fixtures/Games/DestinationGoteborg/PublicDestinationGoteborg.php`: the real manifest, but public. `tests/TestCase.php` binds it each time the app is made (`refreshApplication()`), so the suite keeps testing the game as it will be when it is released again.
    - The 3 that broke are in `tests/Feature/ProductionTest.php`. They make the app a second time inside the test, which drops a binding made in `setUp()`. Binding in `refreshApplication()` should reach them without a change to the file. That last step has not been tried yet.
    - New test with the real manifest, without the binding: a guest and an account without access get 404 on the game's front page, an account with access gets 200, and the start page and the lobby do not list the game for a guest.
4. Rules and guide: `.ai/rules/game-modules.md` (rule 4) and `docs/adding-a-game.md` ("Release") get the exception: only the owner may take a released game back to beta, and public files that already exist may stay. `.ai/rules/documentation.md` and `.ai/rules/avatars.md` get the same exception in one sentence each.
5. `README.md`: a note that the game is in closed beta. "Run it yourself" gets the way in, since "Play as guest" no longer leads to a match: register, confirm the address, `php artisan users:make-admin`, then tick beta access on `/admin/users`. Each step is run once from a fresh copy before it is written.
6. `TODOS.md`: T27 is ticked with the badge decision noted. T35 gets "turn beta off, remove the test binding and the README note", and its open question about previewing is answered. T42 gets a note that no published game may exist.

### What happens when something fails

- **You deploy and cannot see the game yourself.** Beta access is per account, admins included. Tick your own account on `/admin/users`; that page is not affected.
- **`games:sync` is not run at deploy.** Access still closes at once, because the manifest decides and not the stored row. Only the version shown would be old.
- **Matches that are running.** Nothing is deleted. Players without access get 404, bots and time limits go on, and a match continues if access is given in time.
- **Someone forgets to turn beta off at release.** The T35 line and the new test, which must then be changed, both say so.

### How it is proven

- The whole PHP suite in parallel, the JavaScript tests, `tsc`, Pint and `php artisan games:check-versions`.
- Known before this work, on this computer: 13 landing tests fail on `main` in this folder and passed in a clean copy, and 1 test needs AVIF support that this PHP lacks. They are compared with `main`, not counted as passed.
- In the browser: the game's front page as a guest (404) and as an account with access (200), the start page, and the lobby as a guest.
- The spec is checked against the code: each component in the folder has a row in the table, and every number is measured again.

### Prior art & build-vs-reuse

- **Q1, what exists:** in this repo, the design language (sections 3, 7, 9 and 16), `resources/js/components/table/` with a five-player preview at `/dev/table`, and today's `board.tsx` with its zoom steps. Outside, train games with a digital version, and WCAG 2.2.
- **Q2, use of each:** design language and table parts: reuse. The preview: adapt its sizes as a starting point. Digital train games: skip as a model; their art and layout are not ours to copy. WCAG: reuse as a check.
- **Q3, strongest evidence against this direction:** `/dev/table` already shows most parts, so T28 could start without a spec. But it has no real map, and the measurements in Part A (parallel routes, shortest step, room at 1440 × 900) are not in it or in the design language.
- **Q4, what the research changed:**

    | Decision                             | Changed (yes/no) | Origin                   | Note                                                                             |
    | ------------------------------------ | ---------------- | ------------------------ | -------------------------------------------------------------------------------- |
    | Keep the vehicle sign on free routes | no               | internal peer/code audit | Unchanged (justified): the W3C summary of 1.4.1 says the same as T29             |
    | List of routes as an equal way in    | no               | brief/baseline           | Unchanged (justified): W3C encourages another way in where map targets are small |

    External decision shifts: 0

- **Q5, where it stopped:** 1 pass, 2 calls (2 searches), no page opened, so both outside facts are search summaries only. Invariance check: would another pass flip a disposition, license constraint or architectural fork? no, because the layout rules are already decided in this repo.

### Order

Part B first, then Part A, as separate commits in one pull request that closes #28. The version bump is shared, so two pull requests would mean two versions for no gain.

### Alternatives

- **A "Beta" label with the game open to all.** The smallest change, and guests keep playing. Not picked, because beta already has a fixed meaning here, and you asked for that status.
- **Beta later, together with T33.** Guests could play for longer. Not picked, because T28 to T32 change the board and cards one at a time, and beta is most useful while that goes on.
- **Changing each of the 355 tests to log in with beta access.** More true to today's state, but a large change that must be undone at release.
- **Two versions of the game side by side.** Testers would get 2.0.0 while others play 1.x. It needs a second module or switches through the code.
- **No spec, start with T28.** The map would be drawn before anyone knows how much space it gets or how far apart parallel routes lie.

### Trade-offs

- Guests lose the only game, and with it the start page's promise that you can play without an account is not true while beta lasts. The text is left as it is because the site password keeps the public out. If the password goes before the release, that text must change.
- Most tests run with a public version of the game, which is not what is deployed. One test covers the real one.
- A written spec can be wrong in ways only a built screen shows. T33 may change numbers, and then changes the spec too.

### What can't be undone

Nothing is lost for good: no data is deleted, and turning beta off opens every link and match again. While it is on, a running match can end for someone without access, because the time limit plays their turns.

### What's still uncertain

- Whether anyone but you has accounts, running matches or shared flights on the live site. It was not checked. If so, they lose access until you tick their accounts.
- Whether the live site still has its password on. The last note here says it does.
- Whether 0.757 at 1440 × 900 is enough for the names to be read. The throwaway page answers it before the spec is finished.
- Whether patterns on pieces can be told apart on a 14.6 px step. T30 decides that with real pieces.

## Review record
