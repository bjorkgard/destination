# A shared chat for matches

Task T68, issue [#129](https://github.com/bjorkgard/destination/issues/129). Branch `feat/match-chat`.

## ELI5

Friends who play in the same match can write short messages to each other.

The chat is part of Game Room, and each game chooses whether to have it. Guests and signed-in players can write in the same match. Only people with a seat can read or write, and the server checks that every time.

The live connection says only "there is news" or "someone is writing". It never carries a name or a message. Each browser then fetches the messages for its own seat.

You can hide another player's messages. The chat closes 24 hours after the match ends, and the messages are then deleted.

No game switches it on in this task. Four Fevers does that in T69. Until then, players see no difference.

## Before → after

| Where                            | Before                  | After                                                                        |
| -------------------------------- | ----------------------- | ---------------------------------------------------------------------------- |
| Talking in a match               | Not possible            | Possible in every game that switches it on                                   |
| What a game does to get a chat   | Would have to build one | Adds one marker to its manifest and places a button and a panel on its table |
| What the live connection carries | A version number        | The same, plus "news" and "someone is writing", both empty                   |
| Who can read a match's messages  | There are none          | Those with a seat, until they leave or the chat closes                       |
| What is stored                   | Nothing                 | The text and the seat, until 24 hours after the match ends                   |
| What players of today's game see | No chat                 | The same                                                                     |

## Why it matters

Four Fevers is a game where everyone wins or loses together, so the players need to agree on what to do. T69 cannot start without this. A later game gets the chat almost for free.

## What caused this work

You approved T68 on 2026-12-26 as one of the changes to Game Room for Four Fevers. You also decided that the channel carries no text, that messages go after 24 hours, and that players can hide each other but not report.

## Big decisions

1. **The chat gets a channel of its own, next to the match's.** Pick: `games.{id}.chat`. The page of a match leaves the match channel when the match ends, but the chat must go on by the result. Leaving a channel also removes everyone else's listeners on it in that browser. With its own channel, the chat can use the same well-tested code for lost connections as the match does.
2. **Where "hide this player" is remembered.** Pick: in the browser. It needs no table and no request, and nobody is told. It does not follow you to another device. The other way is to store it on your seat, which follows an account but adds a column, a route and tests.
3. **Limits.** Pick: 300 characters for a message and 20 messages a minute for each person. That is room for a plan for the turn and stops a flood. Both are one number each to change.
4. **No word filter.** Pick: none. Names have a list of blocked words, but the chat is between people who shared a room code, and hiding is the tool you decided on. A filter would also stop harmless words. It should be looked at again together with reporting, before strangers can meet.
5. **When someone deletes their account, their messages go too.** Pick: at once. Otherwise words they wrote would stay under "Former player" for up to a day after the match.
6. **Bigger outcome (recommended off): switch the chat on in Destination Göteborg now.** Your testers would use it with real people weeks before Four Fevers is ready, and find what tests do not. It takes a place for the button and the panel on that table at every size, a new minor version and a round on phones. It would be a task of its own.

## Implementation plan

People in a match have no way to talk, and the live channel of a released game is public, so text can never go there. The one idea is that the chat follows the same pattern as the match: an empty signal, and then a request that the server checks against the seat. Added: one table, one marker for manifests, one policy method, three routes, two small events, one command, one hook and two components. The hook for live updates is reused, with two small options. Nothing can be deleted, since there is no chat today.

### What I checked in the code

| Where                                          | What it means here                                                                                                                                                                               |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `resources/js/hooks/use-updates.ts`            | Handles lost connections, sleep and polling every 5 seconds. Ends with `echo().leave(name)`, which removes the whole channel, so two users of one channel would break each other                 |
| `pages/games/show.tsx` in Destination Göteborg | Stops following the match channel when the match is over                                                                                                                                         |
| `app/Events/GameChanged.php`                   | Public channel when guests may see the game, otherwise private. The chat uses the same choice                                                                                                    |
| `routes/channels.php`                          | `games.{id}` does not match `games.{id}.chat`, so the new name needs its own line                                                                                                                |
| `Game::seatOf()`, `GamePolicy::play()`         | Already find the seat of a guest or a user, refuse those who left, and answer 404                                                                                                                |
| `Game::booted()`                               | A new `version` broadcasts and makes other players' moves out of date. A chat message must never change the match's row                                                                          |
| `CleanGames`, `updated_at`                     | The age of a match counts from `updated_at`, so a message must not touch it either. For a finished match it is the time of the end, as `RecordResults` also uses it. The command runs every hour |
| `config/reverb.php`                            | Clients may not send events, and 10 channels per connection are allowed. The page uses 2                                                                                                         |
| `DeleteAccount`                                | Keeps the seats of finished matches under "Former player", so messages must be deleted by themselves                                                                                             |
| `HandleInertiaRequests`, `useHttp`             | There is no Axios, so the socket's id must be sent by hand for "to everyone but me"                                                                                                              |

### Steps

Tests come first in each step.

1. **The switch.** `App\Games\Contracts\HasChat`, an empty marker like `SharesResult`, and `GameRegistry::hasChat()` beside `hasSharedResult()`.
2. **Storage.** Migration `chat_messages`: `id`, `game_id` and `game_seat_id` (both deleted with their row), `text` (300 characters). No time is stored, since nothing shows it. Model `ChatMessage` with a factory, and `Game::chatMessages()`.
3. **Who may.** `GamePolicy::chat()` allows a person when `play()` does, the game is visible to them, the game has `HasChat`, the match is a room, and it has not been finished for 24 hours. Everything else is 404. `Game::CHAT_HOURS = 24` is used here and in `chat:clean`.
4. **Routes in `routes/web.php`**, with `IdentifyGuest`, `EnsureHasHandle` and `can:chat,game`, and the same 404 for an unknown match:
    - `GET matches/{game}/chat`: the newest 100 messages, oldest first, as `{id, seat, text}`. Never a name or a user id. The page already knows the names by seat. It replaces its whole list each time, so a deleted message disappears and none can be skipped.
    - `POST matches/{game}/chat`: takes the text and the seat number that the page shows as its own, stores the text and answers 204. If the seat is no longer the sender's, because someone signed in or out in another tab, it answers 409 and stores nothing. The sender's page then fetches, like everyone else's.
    - `POST matches/{game}/chat/typing`: stores nothing and answers 204.
5. **Sending safely.** In one transaction, storing locks the match's row and then the seat's, reads both again, and asks `GamePolicy::chat()` once more. Someone who left or deleted their account while the message waited gets 404, and nothing is stored or announced. The match's row is locked but never changed. `DeleteAccount` clears the seats first, which waits for the same lock, and then deletes their messages.
6. **Limits** in `AppServiceProvider`, for each user id or guest hash, with a higher one for each address: 20 messages, 30 typing signals and 180 fetches a minute. The text is required, at most 300 characters, one line, without control characters.
7. **Signals.** `ChatChanged` and `ChatTyping`, both with an empty payload, sent at once and after the commit, and a failure to send is only reported. `GameChanged::channel()` gets an optional suffix, so the rule for public or private stays in one place. `ChatTyping` leaves out the sender. `routes/channels.php` uses its existing check for both names.
8. **What the game sends to its page.** `App\Http\Resources\ChatResource::for($game)` gives `{gameId, channel}`, or null when there is no chat. T69 puts it in the page data of its match.
9. **Live updates.** `useUpdates` gets `event` (today's `GameChanged` is the default) and `onSignal` for the typing event. News without a version means "ask now". The chat also asks when the panel opens and every 30 seconds while the page is in view, even when connected. A lost signal, a deleted account and the closing time are then noticed without news.
10. **The page.** `resources/js/lib/chat.ts` has the pure parts: counting unread messages, and reading and writing the browser's memory. `hooks/use-chat.ts` ties them together. `components/chat/chat-button.tsx` and `chat-panel.tsx` are placed by the game.
11. **Cleanup.** A new command, `chat:clean`, runs every minute and deletes the messages of matches finished more than 24 hours ago. `game:clean` runs only every hour, which would keep them for up to an hour too long. Unfinished matches that `game:clean` removes take their messages along.
12. **Preview and documents.** Every state of the button and the panel on `/dev/table`. A part "Chat" in `docs/adding-a-game.md`, the two components in `docs/design/design-language.md`, both privacy texts with their date, Swedish texts in `lang/sv.json`, and T68 ticked in `TODOS.md`. The README stays, since no published game has a chat.

### What people see

- **Button:** "Chat", at least 44 x 44 px, with the number of unread messages on its corner. Screen readers hear "Chat, 2 new messages". When the chat is closed, the first unread message is also announced once, as "New message in the chat", without its text.
- **Panel:** not a dialog, so the match can go on beside it. It takes the size the game gives it, down to 100 px high. Opening it moves the focus to its heading, not to the field, so a phone does not raise its keyboard. Escape or the cross closes it and returns the focus. What was written is kept.
- **Messages:** the player's name and seat colour, then the text. Plain text only, and links are not made clickable. The list has `role="log"`, so new messages are read out. It follows new messages only if you were already at the bottom.
- **Typing dots:** "Someone is writing" with three dots, for 5 seconds after the last signal or until a message arrives. The dots stand still with reduced motion. The page sends at most one signal every 3 seconds.
- **Hide:** a press on a player's name in the panel gives "Hide messages from :name". Their messages become one row, "Messages from :name are hidden", with "Show". Hidden messages are not counted, announced or read out.

| State              | What the panel shows                                                                                                                                                                                          |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Loading            | An empty list, announced to screen readers. The field can be used                                                                                                                                             |
| Empty              | "No messages yet. Only the players in this match can read them."                                                                                                                                              |
| Sending            | The button waits. The text stays in the field until the server has it                                                                                                                                         |
| Too fast           | "Wait a moment before you write again." The text stays                                                                                                                                                        |
| Not sent           | "We do not know if your message was sent." The list is fetched, and the text stays                                                                                                                            |
| Connection lost    | "Connection lost. Trying again". The messages stay, and the page asks every 5 seconds                                                                                                                         |
| Closed or no seat  | "The chat is closed." The messages and the field go, and the page stops asking                                                                                                                                |
| Another player now | "You are now playing as someone else. Load the page again." The text stays and is not sent                                                                                                                    |
| Session expired    | The match page's own message for it, with its way to load the page again. The page stops asking and never sends the text by itself. When the site password is asked for again, `reloadIfGated` loads the page |

### What can fail

| What                                               | Then                                                                                                             |
| -------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Reverb is down                                     | The message is stored. A page that has lost its connection asks every 5 seconds. Sending waits at most 2 seconds |
| One signal is lost, but the connection stands      | The message arrives within 30 seconds, or when the panel opens                                                   |
| No answer when sending, but the message was stored | The page fetches, so the message shows. Pressing "Send" again would give two. Accepted                           |
| Two people send at the same moment                 | The lock gives them an order, and both reach everyone                                                            |
| A message is sent while someone makes a move       | One waits for the other for a moment. The move stays valid, since the version is untouched                       |
| A player leaves with the chat open                 | Their next request gets 404, and the panel closes the chat and removes the messages                              |
| A guest adds the match to an account               | The seat is the same, so the messages stay theirs. Their name changes with the seat                              |
| More than 100 messages in a match                  | Only the newest 100 are shown                                                                                    |
| `localStorage` is blocked or full                  | Hiding and the unread mark last until the page is loaded again                                                   |
| The scheduler does not run                         | The chat still closes after 24 hours, but the texts remain in the database until it runs                         |

### Tests

- **`tests/Feature/Games/MatchChatTest.php`**, with fixture games that have the marker, one public and one beta:
    - a guest and a user write in the same match and read each other's messages
    - 404 for a stranger, a person who left, an unknown match, a lobby, a match without other people, a game without the marker, and a beta game without access, on all three routes
    - 300 characters are accepted, and 301, an empty text, only spaces, and control characters are refused
    - the 21st message in a minute gets 429, and another player can still write
    - both signals go to the right channel with an empty payload, public and private, and a stored message carries no text there
    - the typing signal leaves out the sender's socket
    - a message changes neither `version` nor `updated_at`
    - at most the newest 100 are returned, oldest first
    - two matches with mixed messages and the same seat numbers: a player in the first never gets a message from the second, at first or later
    - a player who leaves, or whose account is deleted, between the first check and the lock gets 404, and nothing is stored or announced
    - a wrong seat number gets 409 and stores nothing, also for a browser with both a guest seat and an account seat in the match
    - open just before 24 hours after the end, and 404 just after
- **`MatchChannelTest`**: the same refusals for the chat's private channel. **`CleanChatTest`**: messages go just after 24 hours and stay just before, those of a running match stay, and the command is scheduled every minute. **The test of `DeleteAccount`**: the account's messages go, and those of others stay.
- **`use-updates.test.ts`**: another event, news without a version, the typing signal, and that the match works as before. **`chat.test.ts`, `use-chat.test.ts`, `chat-panel.test.ts`**: unread, hidden, blocked storage, a lost signal, a quiet page that passes the closing time, a deleted player's messages that go from an open panel, 401 and 419, the socket's id in the header, every state in the table above, and the names for screen readers.
- **By hand, before the pull request:** switch the chat on locally in Destination Göteborg, without committing it. One user and one guest in two browsers with Reverb running, then with Reverb stopped, at 375 px, with the keyboard, and with VoiceOver. That game is beta, so it is also made public locally for the guest.
- Last: `composer ci:check`, on MySQL in CI, and `graphify update .`.

### Prior art & build-vs-reuse

**Q1. What exists?** Here: the live updates, the seats, the policies, the cleanup and the marker pattern. Outside: two maintained Laravel packages, and typing signals in Echo ("whisper").

**Q2. Each candidate.**

- `useUpdates`, `GamePolicy`, `GameChanged::channel()`, `game:clean`: **reuse**.
- `musonza/chat` (MIT, pushed 2026-12-24): **skip**. It brings conversations, participants, reactions and encryption. Our seats already say who takes part.
- `munafio/chatify` (MIT, pushed 2026-12-09): **skip**. Its readme describes messages between authenticated users and a bundled Vue interface. We have guests and React.
- Echo's `whisper`: **skip**. The documented examples use private channels, guests cannot join ours, and our Reverb accepts no events from clients.
- `role="log"` for the list (W3C, ARIA23): **adapt**.

**Q3. The strongest evidence against building.** Both packages are maintained and already have typing or blocking. But the hard parts here are guests, seats, beta access and a channel without text, and those we would have to build around either of them.

**Q4. What the research changed.**

| Decision                                      | Changed | Origin                   | Note                                                            |
| --------------------------------------------- | ------- | ------------------------ | --------------------------------------------------------------- |
| Send the socket's id by hand for typing       | yes     | external primary source  | Laravel's documentation: only a global Axios sends it by itself |
| `role="log"` instead of our own announcements | yes     | external primary source  | ARIA23 uses a chat as its example                               |
| A channel of its own                          | yes     | internal peer/code audit | `leave()` and the end of a match                                |
| Build instead of a package                    | no      | engineering judgment     | Unchanged (justified): no package fits guests with seats        |

External decision shifts: 2

**Q5. Where it stopped.** One pass: 1 search, 2 verifications, 4 sources read, 0 failed. Two sources changed a decision and two only confirmed one. Invariance check: would another pass flip a disposition, license constraint or architectural fork? no, because guests and seats decide the design, and both are in our own code.

| Candidate            | Kind         | Claim Status  | URL                                                       | HTTP | Cited As Spec | API Fields                                |
| -------------------- | ------------ | ------------- | --------------------------------------------------------- | ---- | ------------- | ----------------------------------------- |
| musonza/chat         | repo_license | verified_live | https://github.com/musonza/chat                           | 200  | no            | default_branch=master license.spdx_id=MIT |
| munafio/chatify      | repo_license | verified_live | https://github.com/munafio/chatify                        | 200  | no            | default_branch=main license.spdx_id=MIT   |
| ARIA23               | spec_or_doc  | verified_live | https://www.w3.org/WAI/WCAG22/Techniques/aria/ARIA23      | 200  | yes           |                                           |
| Laravel broadcasting | spec_or_doc  | verified_live | https://github.com/laravel/docs/blob/13.x/broadcasting.md | 200  | yes           |                                           |

### Alternatives

- **Send the text over the live channel.** Fastest, but the channel of a released game is public, so anyone with the match's address could read it. You ruled it out.
- **Use the match's own channel for the signals.** One channel fewer, but the two parts of the page would remove each other's listeners, and the match stops listening when it ends.
- **Put the messages in the match's page data.** No new requests, but every message would then need a new version of the match, which makes other players' moves out of date.
- **Let each game own its chat routes.** That fits the module pattern, but every game would repeat three routes and their checks. One forgotten check would leak messages.
- **Use a package.** See above.

### Trade-offs

- Every message costs each player one more request, which fetches the newest 100 messages again. That is at most about 30 KB of English text, and far less in a normal match. An open page also asks twice a minute when nothing happens.
- The typing dots cannot say who is writing, and they also show for someone you have hidden, since the signal holds no name.
- Until T69, the code is used only by tests and the preview.
- A person who knows a match's address can hear that something is written in it, but not what or by whom. The same is true of moves today.

### What can't be undone

- Deleted messages are gone for good. That is the purpose, but a mistake in the cleanup would delete too early. The tests check both sides of the 24 hours.
- If the check of seats were wrong, private messages could be read by others, and that cannot be taken back. Every route goes through one policy method, and no game has the chat on when this is merged.
- Reverting the code leaves an empty table until the migration is rolled back.

### What's still uncertain

- Whether 300 characters and 20 messages a minute feel right. Only real matches in T69 can tell.
- Whether the panel is pleasant at 100 px high on a phone with the keyboard up. The design of Four Fevers has not laid that out, and T69 must try it on a real phone.
- How long backups of the production database are kept. I cannot see that from here. If there are backups, a deleted message lives on in them, and the privacy text must say so.

## Review record

Read once by gpt-6.3-astra.

- F1: fixed: sending locks the match and the seat, reads them again and repeats the check. `DeleteAccount` clears the seats before it deletes their messages. Tests for both.
- F2: fixed: the page sends the seat it shows. Another seat gets 409, and nothing is posted.
- F3: fixed: a command of its own runs every minute, so the texts go at 24 hours and not up to an hour later.
- F4: fixed: the page also asks every 30 seconds and when the panel opens, and it removes the messages when access is lost. The times under "What can fail" are corrected.
- F5: fixed: each fetch replaces the whole list with the newest 100, in place of "after this id".
- F6: fixed: a test with two matches, mixed messages and the same seat numbers.
- F7: fixed: 401 and 419 use the ways back that the match page already has. Text is never sent again by itself.
