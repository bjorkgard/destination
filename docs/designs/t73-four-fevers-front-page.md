# A front page for Four Fevers, with the picture for its box and two avatars

Task T73 in `TODOS.md`, issue [#134](https://github.com/bjorkgard/destination/issues/134). Branch `feat/four-fevers-front-page`.

## ELI5

Today the front page of Four Fevers is a white card with a name, one sentence and a "Play" button.
After this it is a real front page. You see the open game box on a dark table under a lamp, with the map and the pieces spilling out.
From there you can play with bots, open a room for friends, or type a room code. A link leads to how to play.
When the game is released, guests can do all of this without an account, and a shared link shows the same picture.
We also draw the picture for the box in the lobby and two avatars: a medicine vial and a helicopter.
You approve those drawings now. They stay out of the website until the release, because anyone could find them there and learn about the game early.
Nothing changes in the rules or in matches that are being played.

## Before → after

|                         | Before                               | After                                                                       |
| ----------------------- | ------------------------------------ | --------------------------------------------------------------------------- |
| The page                | A white card                         | The open box on the table, always in the evening                            |
| Start with bots         | "Play"                               | "Play with bots", the main button                                           |
| Open a room             | Two presses away                     | "Create a room" on the page                                                 |
| Join with a code        | Hidden on the page for a new room    | A field on the page                                                         |
| How to play             | Nothing, unless T70 has added a link | A link beside the buttons, to the page that T70 makes                       |
| A shared link           | No picture or text                   | Name, description and the picture, when the game is released                |
| Lid picture and avatars | None                                 | Approved and stored beside the game's other beta art. T77 makes them public |

## Why it matters

The front page is the first thing a new player sees of the game, from the lobby and from a shared link. T77, the release, cannot start without it.

## What caused this work

T46 made the white card as a placeholder and left the real page to T73. The blockers, rooms (T57) and the pieces (T63), are done.

## Big decisions

1. **What does the page show?** Pick: the open box with its board and pieces, as one still picture made in Blender from the models the game already has. The design language asks for the open box. The other way is the painted map alone. It is quicker, but it looks like the match and not like an invitation.
2. **Which is merged first, this or T70?** Pick: T70. Another session is planning it now, on `feat/four-fevers-how-to-play`, with a page of rules and a guided match. This page then links there and repeats nothing. The drawings take the time until then. The other way is to merge this first with a short text of rules on the page, which T70 would take away again.
3. **Which two avatars?** Pick: a medicine vial and a helicopter. Both belong to the game, can be told apart at 24 px and are pleasant to be seen as. The other way is to swap one for Ember, the spiky fever. It is more striking, but it is a disease.
4. **What is on the lid?** Pick: a drawing in ink and watercolour, as on the cards: a small plane over a globe, with the four fevers growing on it. It needs the same paid image generator as the cards. I ask you before the first picture is ordered. The prompt does not name the game. The other way is a crop of the Blender picture. It is free, but the design language says that lids are drawn.
5. **Where do the lid and the avatars wait?** Pick: in `resources/games/four-fevers/release/`, which the site does not build or serve. The repository is public, so someone who reads the code can find them there, as they can the game's map and cards today. The other way is to keep them only on your computer, where they can be lost.
6. **Should the picture move?** Pick: no. T74 makes the moving table for the start page. Movement here is an extra (recommended off).

Bigger outcome (recommended off): a visitor plays the first turn on the real board, right on the front page, before choosing anything. It takes most of T70's guided match, so it is better judged there.

## Implementation plan

The problem: the page is a placeholder, and the release needs a real one that gives nothing away while the game is beta. The one idea: one Blender scene gives the picture of the page, and its wide version is also the picture of a shared link. The page reuses the bar, the buttons and the sheet of the platform. The picture goes through the route that already sends the map to beta players only. The white card of today's page is deleted.

### Steps

1. **The scene.** `resources/art/four-fevers/front.py`, new. It uses the models in `objects_models.py`, `map-large.webp` with the routes and city discs of `world-map.tsx` drawn over it as the board, and the wood and the lamp as `resources/art/landing/scene.py` sets them. It holds an open box, the lid leaning on it, part of the board, the four fevers, pawns, a station, a plane and a boat. The left of the wide picture and the lower part of the tall one are dark and empty, for the text. The board has no city names: the design language allows no text in such a picture, and the names differ by language. The part that shows is compared with the board in a match. The lid's drawing (step 4) is on the leaning lid. **You see a small draft before the full render.**
2. **The picture files**, in `resources/games/four-fevers/`, with the sizes and limits of the landing page's stills:

    | File              | Size        | At most, AVIF | At most, WebP |
    | ----------------- | ----------- | ------------- | ------------- |
    | `front-wide-1280` | 1280 x 720  | 130,000 bytes | 162,500 bytes |
    | `front-wide-2560` | 2560 x 1440 | 260,000 bytes | 325,000 bytes |
    | `front-tall-720`  | 720 x 1280  | 90,000 bytes  | 112,500 bytes |
    | `front-tall-1080` | 1080 x 1920 | 160,000 bytes | 200,000 bytes |

3. **The server.**
    - `MapPictureController::TYPES` and the pattern in `routes.php` get the eight files.
    - `FrontPageController` sends the addresses of the pictures, `minPlayers`, `maxPlayers` and `pageAppearance: dark`, as Destination Göteborg does. It passes `front-wide-1280.webp` to `PublicPage::og()`.
4. **The lid picture.** Drawn, cropped and encoded to the four files that the guide lists, in `release/`. `SOURCES.md` gets the prompt, the date, the SHA-256 and the commands.
5. **The avatars.** `release/avatars/vial.svg` and `helicopter.svg`, drawn by hand as painted wooden pieces within the limits of the guide. Their keys will be `four-fevers/vial` ("Medicine vial", "Medicinflaska") and `four-fevers/helicopter` ("Helicopter", "Helikopter"). T77 declares them in the manifest, because a key is permanent once it is in use.
6. **The page**, `pages/front.tsx`, rewritten:
    - `PlatformBar`, with its link to the lobby as the way back, and a link to skip to the content.
    - The picture behind the text, as a `picture` with the tall files for upright windows. It has an empty `alt`, since the text says it all, and loads first.
    - The `h1`, the description, "2–4 players. No account needed.", "Play with bots" in blue, "Create a room" in white, and a link "How to play" to `/games/four-fevers/how-to-play` from T70.
    - A `PaperPanel` with the room code.
    - A footer with the version and `LegalLinks`.
    - Focus goes to the heading on arrival, with `useArrival`.
7. **The room code.** The logic in `find-room-form.tsx` moves to `use-find-room.ts` in the same module, as Destination Göteborg has it. The form on the page for a new room keeps its look. The front page draws the field with `SheetField`, whose colours are right in the evening. `TextField` is made for a white card. `SheetField` does not read its error out, so the front page puts the error in an element with `role="alert"`, as Destination Göteborg does, and the field still points to it.
8. **Texts.** New ones go in `lang/sv.json`. None of them names the game or its fevers, since every visitor gets that file.
9. **Documents.** The next minor version and its changelog: 1.22.0, if T70 takes 1.21.0. `docs/adding-a-game.md` says where a beta game's lid and avatars wait, and that a game can send its own picture to `og()`. `docs/design/design-language.md`, sections 3 and 11: this front page is always evening too. `TODOS.md`: tick T73, and give T77 these steps: move the files, declare the avatars with their Swedish labels, and add `Allow: /games/four-fevers$` and `Allow: /games/four-fevers/map/front-wide-1280.webp` to `public/robots.txt`, so that the other pictures stay closed. `PublicPagesTest` then needs both lines in its list, and its check that each address exists must match a real GET request, since it compares text today and cannot see that `map/{file}` covers the picture.
10. Run `graphify update .`, Pint, the type check and the affected tests.

Order: the drafts of the picture, lid and avatars come first, for your yes. The page is built meanwhile with a plain dark ground. The branch takes in `main` when T70 is merged, since both change `front.tsx` and its test.

### Day one

What a beta player does on the page, from the first version on. A guest can do the same after T77.

| Action                   | How often                | Source                    | Feature                     | Route                            | First build        | Check                                           |
| ------------------------ | ------------------------ | ------------------------- | --------------------------- | -------------------------------- | ------------------ | ----------------------------------------------- |
| Start a match with bots  | Most visits              | T73: "play with bots"     | The blue button             | `four-fevers.play.create`        | This pull request  | `front.test.ts`, and a guest in `FrontPageTest` |
| Open a room for friends  | When playing together    | T73: "open a room"        | The white button            | `four-fevers.rooms.create`       | This pull request  | The same                                        |
| Join with a code         | Once per friend and room | T73: "join with a code"   | The field for the room code | `four-fevers.rooms.show`         | This pull request  | `front.test.ts`, and a guest in `FrontPageTest` |
| Learn the game           | Once per player          | T73: "how to play"        | The link beside the buttons | `/games/four-fevers/how-to-play` | When T70 is merged | `front.test.ts`                                 |
| Share the page in a chat | Now and then             | T73: "Open Graph picture" | Name, text and picture      | `four-fevers.show`               | Public in T77      | `FrontPageTest`                                 |

### Prior art & build-vs-reuse

- **Q1, what exists:** the front page of Destination Göteborg, the lamp and the wood of the landing page's scene, the models of this game and the route for its pictures, all in this repository.
- **Q2:** reuse the bar, the buttons, the sheet, `SheetField`, `PublicPage::og()`, `useVisit` and the picture route. Adapt the order of the parts from the other front page and the lamp from `scene.py`. Build the scene and the page's own layout. Nothing comes from outside.
- **Q3, the strongest evidence against:** a second copy of a page's order can drift from the first. The differences are larger than what is shared, and a third game will show what is common.
- **Q4:** nothing outside the repository was searched. External decision shifts: 0.
- **Q5:** stopped after one pass through this repository.

### What can fail

| What happens                                   | Then                                                                                                                                                                                                               |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| The picture is slow or does not load           | The ground is dark from the start, so all text can be read and nothing moves                                                                                                                                       |
| A guest or a player without beta access        | 404 for the page and for each picture, as today                                                                                                                                                                    |
| The room code has the wrong form               | The error shows at the field and is read out. The page stays                                                                                                                                                       |
| No room has the code                           | The room page opens with the code filled in and says so, as today                                                                                                                                                  |
| The connection is lost when looking for a room | The same banner as there. The code stays in the field                                                                                                                                                              |
| The text lies on a light part of the picture   | A dark layer lies behind the text. The contrast is measured at 375, 768 and 1440 px and is at least 4.5:1                                                                                                          |
| Large text or a long Swedish word              | The page grows downwards, and the heading may break                                                                                                                                                                |
| The release forgets a file                     | `LidPictureTest` and `AvatarArtTest` already fail for a released game whose files are wrong or whose declared avatars are missing. The lid has no such guard for a game with no lid at all, so T77's list names it |

### Tests

- **`FrontPageTest`:** the new props for a beta player in both languages; dark from the server on; the Open Graph title, text and picture; no guest cookie and nothing stored. The tests for 404 stay.
- **Each front picture:** sent with the right type to a beta player, 404 to a guest and to a player without access, right size, within its bytes, no metadata.
- **As released:** with the manifest bound as released, a guest gets the page and its picture, and can open "Play with bots" and "Create a room". A guest who goes to the address that the field makes for a friend's code gets that room, and an unknown code gets the page to try again.
- **`LidPictureTest` and `AvatarArtTest`:** the checks of size, bytes and drawing also read `release/`. The checks that nothing public announces a beta game stay as they are.
- **`front.test.ts`:** the links to bots, rooms, lobby and how to play; a code of the wrong form shows its error, reads it out also when Enter is pressed in the field, and sends nothing; a code of the right form goes to the address of that room, also when typed in small letters; the version.
- **By eye:** 375, 768 and 1440 px, in both languages, by keyboard, with the picture blocked, and at 200% text. The lid is looked at in the lobby on this computer only, and the avatars at 24 and 32 px on light and dark.

### Alternatives

- **Copy Destination Göteborg's page.** Most of it is the 3D city and its light. Only the order of the parts is reused.
- **One shared front page for all games.** Two pages with very different pictures are too few to know what is common. It can be made when a third game comes.
- **Use T74's landing picture.** It does not exist yet and may not be seen before release. T74 can start from this scene instead.
- **Put the pictures in `public/`.** Simpler, but it would announce a beta game.

### Trade-offs

- The picture goes through PHP and not straight from the web server. It is kept by the browser for a year, so this is paid once per visitor.
- The page is always in the evening, also for a player who chose Light.
- The page waits for T70.

### What can't be undone

- The image generator costs a small sum for each picture, and the prompt is sent to OpenAI. I ask before the first one.
- What is pushed to the public repository can be read there, also after it is removed. The game's map, cards and rules are there already.
- Nothing else: no data changes, and no file is added to the public site.

### What's still uncertain

- When T70 is merged. If it takes long, decision 2 can be turned round.
- How the scene looks. The draft in step 1 settles it before the long render.
- How many tries the lid needs. The cards needed one or two each.
- How long the full render takes. The pieces alone took 25 to 60 minutes.

## Review record

One read by another model, `gpt-6.3-astra`, on 2027-01-01. Each point was checked in the code.

- F1: fixed: the board in the picture gets its routes and city discs. City names stay out, because the design language allows no text in the picture.
- F2: fixed: a guest with a valid code must reach the right room, and a wrong form and an unknown code are tested apart.
- F3: fixed: the error of the room code is read out, with a test for Enter in the field.
- F4: fixed: T77 gets the exact line for `robots.txt` and both changes in `PublicPagesTest`.
