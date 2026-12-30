# Design quality: beautiful, tactile, digital-first

Globs: `resources/js/**`, `resources/css/**`, `public/**`, `resources/views/**`

Players only come back to a game that looks and feels good. Visual quality is a feature, not polish for later.

## Rules

1. **Never ship a dashboard.** A game screen is a table with objects on it: a board, cards, pieces, a score track. Do not build game screens from generic panels, cards-with-borders or admin-style layouts. Platform pages (landing, lobby, auth, settings) use the same table design language.
2. **Own that the games are digital.** Use what a cardboard box cannot do: lighting, depth, 3D, camera moves, particles, animated card draws, pieces that drop and settle, celebrations on scoring. The end-of-game flight in Destination Göteborg is the bar to meet.
3. **Physical objects read as physical.** Pieces, cards, dice and tokens get depth: a light direction (top-left), a soft contact shadow, a highlight and a material (wood, paper, felt, enamel). Use the shared primitives in the design system before drawing new ones.
4. **Readable before pretty.** Show only what the player needs to decide their turn. Move the rest to hover, selection or a detail view. Colour is never the only signal: pair it with a number, symbol or pattern. One exception, decided by the owner: free routes on the board of Destination Göteborg show their type by colour only, because players read a number there as how many cards the route costs. The routes list, the hover text and the slip of a pressed route name the type.
5. **Motion has a purpose and an off switch.** Every effect tells the player something happened. Respect `prefers-reduced-motion`: keep the state change, drop the movement.
6. **Performance is part of beauty.** Images are AVIF with a WebP fallback and sized per breakpoint. One exception: the moving pieces of the landing page are AVIF only, since the still under them has the fallback. Heavy 3D loads after first paint and never blocks play. Check phones, not only desktop.
7. **Original art only.** No copied art, logos or brand liveries (for example Västtrafik's). Art evokes its setting without imitating a real brand.
8. **Check it in the browser.** A visual change is not done until it was looked at on desktop and phone widths, in light and dark where both exist.

9. **The printed board is the reference.** The board of a game follows its printed edition in layout, colours and feel, not a mood of our own. Effects may bring it to life. Rule 7 still holds: arrange and colour it like the printed one, but never trace or copy its drawing, lettering, symbols or logo. A photo of a printed board is never committed, and no issue, document or page names the game it shows. A game without a printed edition starts from a sketch of its own.
10. **Everything that lies on a board is 3D.** Pieces, pawns, buildings, markers and cards have a body, a side, light from the top left and a shadow. What is printed on the board, such as routes, names, tracks and places for cards, is flat. A flat shape may stand in while a picture loads, when it fails, and for a player who asks for more contrast.
11. **Shared cards lie on the board.** Decks, used cards and open cards lie in printed places on the board when a card is at least 64 px wide there. A pile shows how thick it is, so that players see cards on top of each other. In smaller windows the piles stay beside the board. A player's own hand always stays outside it. The room that this frees goes to the board.

Rules 9 to 11 were decided by the owner on 2026-12-30. The boards that do not follow them yet are changed by T79 to T85 in `TODOS.md`.

## Where the design language lives

In [`docs/design/design-language.md`](../../docs/design/design-language.md): the idea, materials, light, colour, type, shape, layout, motion, primitives, mood per page and the tokens. Read it before you design or build anything a player sees. Section 16 says which sections each task needs, and section 12 what a game may change.

## Building with the table primitives

The shared objects are in `resources/js/components/table/`: `TableSurface`, `PaperPanel`, `TactileButton`, `PlayingCard`, `Piece`, `Die`, `Token` and `ScoreTrack`. The tokens are in `resources/css/app.css`. New table and game pages use them, and `TactileButton` for buttons. The platform pages for logging in and settings use `SheetField` from the same folder for fields, and settings also `SheetDialog` and `SheetChoice` for dialogs and choices. A page not yet redesigned keeps `ui/button` until its own task, and says so in one comment in the file.

To see them on a page:

1. `composer setup`
2. `composer dev`
3. Open `/dev/table` (local and testing only).
