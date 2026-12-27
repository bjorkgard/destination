# Sound in the platform

Task T66, issue [#127](https://github.com/bjorkgard/destination/issues/127). Branch `feat/platform-sound`.

## ELI5

Game Room gets one way to play sounds, and every game shares it.

Sound is on from the start, at a low volume. A button turns it off or on with one press. A row in the game's menu sets the volume to low, medium or high. Your browser remembers both, for every game and also for guests.

Nothing is heard and nothing is fetched before you have pressed something on the page. If you have turned sound off, no sound files are fetched at all.

We do not override a phone's silent switch. On an iPhone that should mean silence. On other devices, use the button in the game.

No game has sounds yet. Four Fevers gets them in T67. Until then, players see and hear no difference.

## Before → after

| Where                            | Before                         | After                                                                     |
| -------------------------------- | ------------------------------ | ------------------------------------------------------------------------- |
| Sound in Game Room               | None, and no code for it       | One player for sounds that any game can use                               |
| What a game does to get sounds   | Would have to build everything | Names its files, says when each one plays, places a button and a menu row |
| The player's choice              | There is none                  | On or off, and three volumes, remembered in the browser                   |
| The design language              | "No sound for now"             | Rules for sound. No design may depend on it, as before                    |
| What players of today's game see | No sound                       | The same                                                                  |

## Why it matters

Four Fevers is planned with sound for moves, outbreaks and your turn (T67). If that game built its own player, the next game would build another, and you would have to turn sound off in each one. Browsers also have strict rules for sound, and it is better to get them right once.

## What caused this work

T66 in `TODOS.md`, approved by you on 2026-12-26. Nothing blocks it, and T67 waits for it. You had already decided: on from the start at a low volume, the switch in view in every match, library sounds first, and only licences that allow the files in a public repository.

## Big decisions

1. **Where the switch shows now (recommended: only in games that have sounds).** You decided that the switch is in view in every match. Destination Göteborg has no sounds, so there it would be a button that does nothing, and people would think that sound is broken. The rule becomes: a game with sounds always has the switch in view. The other choice is to put it in Destination Göteborg too, which also takes a new place in its status line and a new version of that game.
2. **Volume (recommended: three levels in the game's menu).** Low, medium and high, with low from the start. The switch stays one press away on the table, and the volume takes no room there. Four Fevers has room for one 44 px button and its design leaves the place of the volume to this task. A slider is finer, but it is harder to use with a thumb and does not work inside a menu that is steered with the arrow keys.
3. **No sound library (recommended).** The browser can already do all we need. Howler, the best-known library, is free to use, but its latest release is from September 2023, and we would still have to write the switch, the memory and the rules around it.
4. **One sound comes with the platform (recommended).** A short click is heard when you turn sound on, or pick a volume while it is on, so you know how loud it is. It comes from Kenney's Casino Audio pack, which is CC0: free for any use, also in a public repository. Approving this plan also approves downloading that pack once, `kenney_casino-audio.zip`, 877 KB, from opengameart.org. Only the one sound we pick is kept.
5. **Leave the phone's silent switch alone (recommended).** On an iPhone, this kind of sound should follow the switch on its side. A page can override that, and we do not. Other phones have their own rules, so we promise nothing about them.
6. **Bigger outcome (recommended off):** sounds in Destination Göteborg as well, so the game people play today comes alive now. It takes about six sounds with licences, an event for each and a new version of that game. It is better as a task of its own once T67 has shown what works.

## Implementation plan

The problem is that Game Room has no sound, and browsers block sound until the visitor has pressed something. The one idea is a small shared player that starts at the first press, and drops a sound that cannot be heard now instead of saving it for later. We add one file for the player, one hook, two small components and one sound file. The server is not touched: no route, table or package. Nothing can be deleted, except the sentence "No sound for now".

### What the code says today

| Where                                                | What it means here                                                                                                                                                            |
| ---------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `resources/js/lib/guide.ts`, `browserStorage()`      | Gives the browser's storage. Not used: the import splits `guide.ts` into a file of its own, so `sound.ts` reads `window.localStorage` itself                                  |
| `resources/js/lib/chat.ts`                           | The pattern for one JSON entry that is checked when it is read                                                                                                                |
| `resources/js/hooks/use-appearance.tsx`              | The pattern for one choice shared by all components, with `useSyncExternalStore`                                                                                              |
| `resources/js/components/chat/chat-button.tsx`       | The pattern for a platform button that the game places on its table, on `TactileButton`                                                                                       |
| `table-menu.tsx` in Destination Göteborg             | Shows how a platform row (`LanguageMenuItem`) lies in a game's menu                                                                                                           |
| `resources/js/components/ui/dropdown-menu.tsx`       | Its ordinary items are used, with the role `menuitemradio`. Its radio items would add Radix code to every page                                                                |
| `app/Games/FourFevers/docs/table-design.md`, part 14 | One 44 px button for sound outside the board. "The place of the volume is left to T66"                                                                                        |
| Vite                                                 | Puts files under 4 KB inside the JavaScript, so a short sound would load with the page. `?url&no-inline` prevents it, and the installed version's `client.d.ts` has its types |

### Files

| File                                                                                         | Change                                                                                                              |
| -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `resources/js/lib/sound.ts`                                                                  | New. The choice (read, check, write) and the player. No React                                                       |
| `resources/js/hooks/use-sounds.ts`                                                           | New. `useSounds(files)` for a game and `useSoundChoice()` for the components                                        |
| `resources/js/components/sound/sound-button.tsx`                                             | New. The switch                                                                                                     |
| `resources/js/components/sound/sound-volume.tsx`                                             | New. The row for a game's menu                                                                                      |
| `resources/js/components/sound/preview-sound.tsx`                                            | New. Both parts and a test button on `/dev/table`                                                                   |
| `resources/js/components/sound/tap.mp3`                                                      | New. The one sound, mono, at most 10 KB                                                                             |
| `resources/js/pages/dev/table.tsx`                                                           | Shows the preview                                                                                                   |
| `lang/sv.json`                                                                               | Sound, Volume, Low, Medium, High. About 100 bytes more in the first Swedish page, since all texts are sent together |
| `docs/design/design-language.md`                                                             | Section 10 gets rules for sound, section 9 the two parts                                                            |
| `docs/adding-a-game.md`                                                                      | A part "Sound" beside "Chat"                                                                                        |
| `resources/markdown/privacy.*.md`, `resources/markdown/credits.*.md`, `README.md`            | The stored choice, and the source of the sound                                                                      |
| `TODOS.md`                                                                                   | T66 ticked, with decision 1 written down                                                                            |
| Tests: `sound.test.ts`, `use-sounds.test.ts`, `sound-button.test.ts`, `sound-volume.test.ts` | New, beside their files                                                                                             |

### Steps

Tests come first in steps 1 to 3.

1. **The choice.** One entry `sound` in the browser's storage: `{"isOn": true, "volume": "low"}`. Anything missing or broken counts as on and low. Nothing is stored until the player chooses. A choice made in another tab is taken over through the browser's `storage` event, so turning sound off in one tab silences both.
2. **The player**, on the browser's Web Audio.
    - It keeps one `AudioContext` for the whole visit, made at the first press and never before.
    - All sounds go through one volume control: 0.25, 0.5 or 1. Off sets it to 0 at once, also for a sound that is playing. The three numbers are set by ear in step 5.
    - `play(name)` plays now or not at all. It drops the sound when sound is off, the file has not arrived, or the browser has paused the audio. Without this, a phone that wakes up would play everything it missed at the same time.
    - It never waits, never throws and never holds up a move.
    - Only the platform's own click may wait, for at most one second, since the press that turns sound on also starts fetching it. Turning sound off, a newer choice or leaving the page cancels it.
3. **The hook.** `const play = useSounds({ move: moveUrl, … })`.
    - It listens for a press or a key anywhere on the page. If sound is on, the first one starts the audio and fetches the files. Later ones start the audio again if the browser has paused it, and fetch again what failed.
    - With sound off it fetches nothing. Turning it on is itself a press, so it starts everything.
    - It stops listening when the player leaves the page. Files already fetched are kept for the visit.
4. **What people see**, on `/dev/table` first.
    - `SoundButton`: a white enamel plate, at least 44 x 44 px, with a loudspeaker, or a crossed one when off. It is a real switch (`role="switch"`) named "Sound", so a screen reader says that it is on or off. Enter and Space work. The shape shows the state, not a colour.
    - `SoundVolume`: "Volume" with low, medium and high as menu items with the role `menuitemradio`. Each is at least 44 px high. Picking one plays the click and leaves the menu open, so levels can be compared. If sound is off, the new level is only saved: nothing is fetched or played, and sound stays off.
5. **The sound.** Download the pack into a folder of its own outside the repository, read its licence file, pick one short click, and convert it to MP3, which every browser we support can play. Listen on a computer and a phone and set the three levels. Only the finished file goes into the repository.
6. **The rules for sound** in the design language:
    - No design may depend on sound. Every sound follows something that is also seen or written.
    - Sound is on from the start at a low volume, and nothing plays before a press.
    - A game with sounds always has the switch in view in a match, and the volume in its menu.
    - A sound plays when its event is seen or not at all. It never holds up a move.
    - A game never makes its own player and never overrides a phone's silent switch.
    - Reduced motion does not turn sound off. They are two choices.
    - The licence must allow the file in a public repository, and each source goes in the credits.
7. **Documents, then all checks.**

### What people see in each state

| State                        | What happens                                                                            |
| ---------------------------- | --------------------------------------------------------------------------------------- |
| First visit                  | The loudspeaker shows that sound is on. Silent until the first press                    |
| Off                          | The crossed loudspeaker. Silent, and nothing is fetched                                 |
| Files still loading          | Those sounds are left out. No spinner, since nothing depends on them                    |
| Files cannot be fetched      | Silent. Tried again at the next press. No error text, since the game works without them |
| The browser has no Web Audio | The switch works and is remembered, and nothing is heard                                |

### What can fail

| What                                              | Then                                                                                       |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| The browser refuses to start the audio            | Tried again at the next press                                                              |
| An iPhone pauses the audio (a call, another app)  | Sounds are dropped until the next press on the page. No burst afterwards                   |
| You wait for others and have not pressed anything | You hear nothing until you do. The browser requires it. "Your turn" is still seen and read |
| The page is loaded again in the middle of a match | Silent until the first press, for the same reason                                          |
| Storage is refused or full                        | The choice lasts until the page is loaded again                                            |
| Sound is turned off while files are on their way  | They may arrive, but nothing is played                                                     |
| Two tabs show the same match                      | Both can play. Turning sound off in one silences both                                      |

### Tests

- **`sound.test.ts`**, with a fake `AudioContext`:
    - on and low without a stored choice, and with a broken or half entry; the choice comes back after a reload; refused storage
    - nothing is made or fetched before the first press, or while sound is off
    - a sound is dropped when off, not loaded or paused, and is not played later
    - with sound off from an earlier visit and a slow file, turning it on gives the click when the file arrives; turning it off again first gives none
    - off silences a sound that is playing; the three levels give three different volumes
    - a failed file is fetched again at the next press and does not stop the others
- **`use-sounds.test.ts`**: a press and a key both start the audio, a paused one starts again, the listeners go when the page does, and a change in another tab is taken over.
- **`sound-button.test.ts`, `sound-volume.test.ts`**: the role, the name and the state for screen readers, the two symbols, and that picking a level while sound is off saves it and leaves sound off.
- **"Loads nothing more than before"**: build before and after, and compare the files that the start page, the lobby and a match of Destination Göteborg ask for. No sound code and no sound file may be among them. The only thing that grows is the text of the first Swedish page, by the five words above.
- **By hand:** `/dev/table` in Chrome, Safari and Firefox with only the keyboard, at 375 px, with all three levels measured to 44 px, and with VoiceOver. **On a real iPhone, by you:** the three levels, the silent switch, and coming back after another app. The pull request names the devices and browsers that were tried, and which stayed silent.
- Last: `composer ci:check` and `graphify update .`.

### Prior art & build-vs-reuse

**Q1. What exists?** Here: the storage helper, the pattern for a shared choice, the button and the menu items. There is no sound code. Outside: Web Audio in every browser, and Howler.

**Q2. Each candidate.**

- `TactileButton`, the ordinary items in `dropdown-menu.tsx`: **reuse**.
- Web Audio: **reuse**. Built in, no upkeep.
- An `<audio>` element for each sound: **skip**. On an iPhone its volume is always 1, so a low volume is not possible.
- Howler 2.2.4 (MIT): **skip**. Latest release 2023-09-19, latest change to the code 2025-11-23, 426 open issues and pull requests.
- Kenney's Casino Audio (CC0): **adapt** one file.

**Q3. The strongest evidence against building.** Howler has years of fixes for odd browsers. But we need short sounds only, with no streaming, sprites or 3D, and the parts that are ours (the switch, dropping late sounds, loading after a press) would remain.

**Q4. What the research changed.**

| Decision                             | Changed | Origin                   | Note                                                                              |
| ------------------------------------ | ------- | ------------------------ | --------------------------------------------------------------------------------- |
| Web Audio instead of `<audio>`       | yes     | external primary source  | MDN's browser data: volume has no effect in Safari on iOS                         |
| Start the audio again at a press     | yes     | external primary source  | MDN: iOS sets the audio to "interrupted" when the visitor leaves the page         |
| Leave the silent switch alone        | no      | brief/baseline           | Unchanged (justified): WebKit's reports say that this is what iOS does by default |
| Keep short sounds out of the scripts | yes     | internal peer/code audit | Vite's limit for small files                                                      |
| Build instead of Howler              | no      | engineering judgment     | Unchanged (justified): little of it would be used                                 |

External decision shifts: 2

**Q5. Where it stopped.** One pass: 2 searches, 4 sources read, 2 claims verified, 2 failed. Two sources changed a decision and two only confirmed one. Invariance check: would another pass flip a disposition, license constraint or architectural fork? no, because the limit on iOS leaves only Web Audio, and the licence is confirmed.

| Candidate                    | Kind           | Claim Status  | URL                                                                                                    | HTTP | Cited As Spec | API Fields                                |
| ---------------------------- | -------------- | ------------- | ------------------------------------------------------------------------------------------------------ | ---- | ------------- | ----------------------------------------- |
| Howler                       | repo_license   | verified_live | https://github.com/goldfire/howler.js                                                                  | 200  | no            | default_branch=master license.spdx_id=MIT |
| Volume on iOS                | spec_or_doc    | verified_live | https://raw.githubusercontent.com/mdn/browser-compat-data/main/api/HTMLMediaElement.json               | 200  | yes           |                                           |
| "interrupted" on iOS         | spec_or_doc    | verified_live | https://raw.githubusercontent.com/mdn/content/main/files/en-us/web/api/baseaudiocontext/state/index.md | 200  | yes           |                                           |
| Autoplay rules               | spec_or_doc    | verified_live | https://raw.githubusercontent.com/mdn/content/main/files/en-us/web/media/guides/autoplay/index.md      | 200  | yes           |                                           |
| Casino Audio, CC0            | spec_or_doc    | verified_live | https://opengameart.org/content/54-casino-sound-effects-cards-dice-chips                               | 200  | no            |                                           |
| Casino Audio, the maker page | spec_or_doc    | failed_fetch  | https://kenney.nl/assets/casino-audio                                                                  | 403  | no            |                                           |
| The silent switch on iOS     | search_snippet | snippet_only  | https://bugs.webkit.org/show_bug.cgi?id=237322                                                         |      | no            |                                           |

### Alternatives

- **An `<audio>` element for each sound.** Simplest, but a low volume is impossible on an iPhone, and you decided on a low volume from the start.
- **Howler.** Less code of our own, but a new package that has had no release since 2023.
- **Fetch the files when the page is idle, before any press.** The first sounds would be ready sooner, but everyone would download them, also those who never press or have a silent phone.
- **Save the choice on the account.** It would follow you between devices, but guests have no account, and a phone and a computer often need different volumes.
- **The volume beside the switch.** Always in view, but Four Fevers has no room for it on a phone.

### Trade-offs

- The choice belongs to one browser. A new device starts at on and low.
- The very first sound can be missing, when the press that starts the audio is also the move.
- Three levels are coarser than a slider. The phone or computer has its own volume as well.
- We look after about a hundred lines that a library would otherwise hold.
- Sound ships before any game uses it, so real play tests it only in T67.

### What can't be undone

Nothing that matters: no data on the server, no message sent and no access changed. A sound file in a public repository stays in its history, which CC0 allows. After a revert, a browser may keep one small unused entry.

### What's still uncertain

- That an iPhone set to silent keeps us silent. It rests on WebKit's bug reports, which I saw only as search results. Your test on a real phone settles it.
- How loud "low" should be. The numbers are a guess until someone listens.
- The maker's own page refused my automated visit. OpenGameArt lists the pack as CC0 by Kenney, and the licence file in the pack is read before anything is kept. If it says something else, I stop and ask.
- The design of Four Fevers has the words "Sound on" and "Sound off" for screen readers. A switch named "Sound" already gives the state. Its document is corrected when that game places the button, since a change there needs a new version of the game.

## Review record

One read by gpt-6.3-astra, 2026-12-27.

- F1: fixed: the platform's own click may wait up to one second for its file, and is cancelled by turning sound off, a newer choice or leaving. Sounds of games are still dropped. A test covers it.
- F2: fixed: volume and switch are independent. Picking a level while sound is off only saves it.
- F3: fixed: the plan promises only that we leave the phone's silent switch alone, and the pull request names what was tried.
- F4: fixed: each volume level is at least 44 px high. The ordinary menu item has that height.
- F5: fixed: the five Swedish words are counted. T66 is read as no new sound code, files or requests, not as no new bytes at all.
