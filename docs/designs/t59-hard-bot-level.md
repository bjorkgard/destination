# A hard bot level in the platform

Task T59, issue [#120](https://github.com/bjorkgard/destination/issues/120). Branch `feat/hard-bot-level`.

## ELI5

Bots in Game Room are easy or normal today. Four Fevers will also need a hard one.

This adds the word "hard" to Game Room, with its texts in English and Swedish. It does not build a hard bot. That is T60.

Each game now says itself which levels it has. Destination Göteborg says easy and normal, as today. If someone sends "hard" to it anyway, the server says no.

There is one trap. Game Room's list of levels also points straight at Destination Göteborg's own bots. With only a new word in the list, that game would accept "hard" and then crash when the bot should play. So the link between level and bot moves into the game, where it belongs.

Players see no difference.

## Before → after

| Where                                    | Before                                                 | After                                       |
| ---------------------------------------- | ------------------------------------------------------ | ------------------------------------------- |
| Levels that Game Room knows              | Easy, normal                                           | Easy, normal, hard                          |
| Levels in Destination Göteborg           | Every level that Game Room knows                       | Easy and normal, said by the game itself    |
| "hard" sent to Destination Göteborg      | Refused, because the word is unknown                   | Refused, because the game does not offer it |
| Which bot plays a level                  | Decided in Game Room, with Destination Göteborg's bots | Decided in each game                        |
| Platform files that import the game      | 8 on the list of exceptions                            | 7                                           |
| What players of Destination Göteborg see | Easy and normal                                        | The same                                    |

## Why it matters

T60, the hard bot for Four Fevers, cannot start without it. It also takes one game's bots out of Game Room's own code, so the next game finds a clean list of levels.

## What caused this work

You approved T59 on 2026-12-26, as one of the changes to Game Room for Four Fevers. You decided that hard means a more skilled bot, and that how hard the match is stays a separate choice.

## Big decisions

1. **Where a game says which levels it offers.** Pick: in the game's own code, in the same list that says which bot plays each level. A level is then offered exactly when it has a bot, and the two can never disagree. The other way is an optional contract on the manifest, as with `SharesResult`. Nothing in Game Room would read it today, since each game has its own start page and its own checks. It is easy to add the day the lobby wants to show levels.
2. **The labels that keep bot level and match difficulty apart.** Pick: write it into T54 and T57 in `TODOS.md`, since Four Fevers has no start screen or room yet. Destination Göteborg has no match difficulty, so nothing can be mixed up there. The other way is to choose the exact words now, without a screen to try them on.
3. **Bigger outcome (recommended off): a hard bot in Destination Göteborg too.** That game is published, so people who beat the normal bot would get a real opponent now. It takes a bot that plans further ahead, simulations that prove it beats normal, a button in two places and a new minor version. It would be a task of its own.

## Implementation plan

`App\Enums\BotLevel` holds the levels, but also maps each one to a bot class of Destination Göteborg. That game accepts every case of the enum. A third case would therefore pass its validation and have no bot. The one idea is a list inside the game, from level to bot class, which both the validation and the bot runner use. Added: one enum case, one small class in the game, one small text helper and two texts. Deleted: the mapping in the enum, its exception in the boundary test, and two copies of the level names in the pages.

### What I checked in the code

| Where                                                              | With a third case                                                                                    | Change  |
| ------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------- | ------- |
| `app/Enums/BotLevel.php`, `bot()`                                  | Imports Destination Göteborg's bots. Only `RunBots::act()` calls it                                  | **Yes** |
| `StoreGameRequest`, `StoreRoomSeatRequest`                         | `Rule::enum(BotLevel::class)` would accept `hard`. These are the only two ways in for a chosen level | **Yes** |
| `RunBots::act()`                                                   | Asks the enum for the bot                                                                            | **Yes** |
| `resources/js/types/game.ts`                                       | `'easy' \| 'normal'`                                                                                 | **Yes** |
| `seats.tsx`, `seat-row.tsx`                                        | Two copies of the names. `seat-row.tsx` would call a hard bot "Normal bot"                           | **Yes** |
| `create.tsx`, `lobby.tsx`                                          | Their choices are written out as easy and normal                                                     | None    |
| `result-sheet.tsx` ("Play again")                                  | Sends the levels of the match just played, so never a level that was refused                         | None    |
| `Game::botLevels()`, `LeaveGame`, `PlayBotTurn`, `PlayOverdueTurn` | A bot that takes over for a person is normal                                                         | None    |
| `OpenMatches`, `SummarizeGames`, `RemoveSeat`                      | Only ask whether a seat has a level                                                                  | None    |
| `game_seats.bot_level`                                             | A string column without a list of allowed values, so no migration                                    | None    |

### Steps

1. **Tests first.** Add `hard` to the refused choices in `StartGameTest` (`bots.1`) and to the refused levels in `RoomTest`. They pass today, because the word is unknown. They must be seen to fail after step 2 and before step 4, which proves that they guard the right thing.
2. **`app/Enums/BotLevel.php`**: add `case Hard = 'hard'`. Remove `bot()` and the three imports.
3. **`app/Games/DestinationGoteborg/Bots/LevelBots.php`**, new: one private constant from level to bot class, with easy and normal. `levels()` returns the levels in it. `for(BotLevel $level)` makes the bot through the container, as today, since tests replace bots there. It throws a `LogicException` that names the level when the game has no bot for it.
4. **`StoreGameRequest`, `StoreRoomSeatRequest`**: `Rule::enum(BotLevel::class)->only(LevelBots::levels())`. **`RunBots::act()`**: `LevelBots::for($level)`.
5. **`resources/js/types/game.ts`**: `BotLevel` gets `'hard'`. **`resources/js/lib/bot-level.ts`**, new: `botLevelName()` ("Easy", "Normal", "Hard") and `botName()` ("Easy bot", "Normal bot", "Hard bot"), each a `switch` over every level, so TypeScript stops a level without a name. `seats.tsx` and `seat-row.tsx` use them in place of their own copies. `create.tsx` uses `botLevelName()` for its two choices.
6. **`lang/sv.json`**: "Hard" is "Svår" and "Hard bot" is "Svår dator", like "Lätt dator".
7. **`tests/Feature/Games/ModuleBoundaryTest.php`**: remove `app/Enums/BotLevel.php` from the exceptions. The test itself demands this.
8. **Version**: Destination Göteborg goes from 1.17.0 to 1.17.1 with a line in its `CHANGELOG.md`, since its module changes and the rules do not.
9. **Documents**: `docs/adding-a-game.md` gets a short part on bot levels: which ones exist, that the game lists its own, and that its requests must accept only those. In `TODOS.md`, T59 is ticked, and T54 and T57 get the line from decision 2. T57 also gets a line that `Game::botLevels()` gives a person's seat the level normal when a bot holds it, while Four Fevers gets its normal bot only in T58. Its takeover must use a level that it has by then, and a test must show it. The README stays, since it says "easy or normal" and that is still true.

### What can fail

| What                                                               | Then                                                                                                                                              |
| ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| A form with `hard` is sent to Destination Göteborg                 | The same validation error as for an unknown level. No match and no seat is made                                                                   |
| A `hard` seat gets into one of its matches another way             | The bot's turn stops with an error that names the level, and the match stands still. It does not quietly play as normal. No code path leads there |
| A new game uses `Rule::enum(BotLevel::class)` without its own list | It would accept levels that it has no bot for. The guide warns about it                                                                           |
| A later level gets no name on the pages                            | `npm run types:check` fails                                                                                                                       |

### Tests

- `StartGameTest`: `hard` is refused for a match against bots, and no match is made. The test that starts with easy and normal stays.
- `RoomTest`: `hard` is refused for a seat in a room, and no seat is added. Easy and normal still work.
- `tests/Unit/Games/DestinationGoteborg/BotTest.php`: `LevelBots` offers exactly easy and normal, gives `EasyBot` and `NormalBot` for them, and throws for hard.
- `resources/js/lib/bot-level.test.ts`: both names for all three levels.
- `resources/js/games/destination-goteborg/pages/games/create.test.ts` and `components/rooms/lobby.test.ts`, both new: the page for a match against bots offers exactly Easy and Normal for each opponent, and the host of a room gets exactly the buttons "Add easy bot" and "Add normal bot". They render the page as the other page tests do.
- Existing: the boundary test, the translation tests (every text is used and has Swedish), the simulation tests and `games:check-versions`.
- Last: `composer ci:check`.

### Prior art & build-vs-reuse

- **Q1, what exists:** `Rule::enum()->only()` in the installed Laravel narrows an enum to some of its cases. `SharesResult` shows how a game can tell the platform something.
- **Q2, reuse or build:** reuse `only()` (part of Laravel, already used without it here). Skip the contract (see decision 1). Build the list from level to bot, since only the game knows its bots.
- **Q3, strongest case against this:** Four Fevers will need a list that looks the same, so a shared contract could save some lines later.
- **Q4, what the research changed:** nothing. External decision shifts: 0.
- **Q5, where it stopped:** one pass over this repo and the framework's source. No web search, since no outside package is in question.

### Alternatives

- **Only add the case, and give hard the normal bot in the enum.** The smallest change, but Destination Göteborg would accept hard and play normal. That is a lie to the player, and the task forbids it.
- **Add the case, and refuse it only in the two requests.** Keeps the platform tied to one game's bots, and leaves a level in the enum that it cannot make. Four Fevers would have to undo it.
- **A method on the manifest or an optional contract.** See decision 1.
- **Wait and do it inside T60.** It would work, since T54 to T58 need only easy and normal. But then a change to Game Room and a new bot land together, which is harder to check.

### Trade-offs

- Each game writes its own small list. Two games will have classes that look alike.
- The word "Svår" is in the texts that every visitor gets, before any game shows it. It names no game.

### What can't be undone

Nothing: no table, no saved match and no address changes, and no seat can be stored as hard until a game offers it.

### What's still uncertain

- The final Swedish words, "Svår" and "Svår dator". They follow "Lätt" and "Lätt dator". No player sees them before T60, so they can be changed until then.

## Review record

Read once by gpt-6.3-astra on 2026-12-27. Each point was checked against the code.

- F1: fixed: two new tests render the page for a match against bots and the room, and check that each offers exactly easy and normal.
- F2: fixed: T57 gets a line about the takeover, which uses normal before Four Fevers has that bot. Destination Göteborg's takeover does not change.
- F3: fixed: "Why it matters" and the alternative of waiting no longer say that Four Fevers needs this before T60.
