# README and documentation

Globs: `**`

A pull request that makes a document untrue also updates that document. Do not leave it for later.

## Rules

1. **Check the documents in every pull request.** This table says where to look. If nothing needs a change, change nothing.

    | What changes                                                                        | Update                                                                                          |
    | ----------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
    | What a player can do in Game Room, or what the README says about a game             | `README.md`: the text, "What you can do today" and "What is coming"                             |
    | A page or a board that a README picture shows                                       | The picture in `docs/images/`, its alt text and its caption                                     |
    | How a game plays, its bots, or a page or board that a picture in its document shows | The game's document (rule 7): the text, the pictures, their alt texts and captions              |
    | Setup, required versions, ports, `.env.example` or a command in a document          | `README.md`: "Run it yourself" and "If something goes wrong"; `docs/adding-a-game.md`: commands |
    | The stack or the architecture                                                       | `README.md`: "Under the hood", the table and the diagram; `docs/adding-a-game.md`               |
    | How a game is added, tested or released                                             | `docs/adding-a-game.md`                                                                         |
    | Look, materials, components or the logo                                             | `docs/design/design-language.md`                                                                |
    | A new source of data, art or sound                                                  | Both files `resources/markdown/credits.*.md`, and "Credits and licence" in `README.md`          |
    | What a game's table on the start page is made of                                    | Both files `resources/games/<slug>/landing/credits.*.md`, which `/credits` shows                |
    | An issue that "What is coming" links to is closed                                   | Remove it there. If players can use the result, add it to "What you can do today"               |

2. **The README names only complete and published games.** A game is published when its manifest's `stage()` returns `GameStage::Released` on `main` and people can play it from start to end. Never name, picture or hint at a game in beta or closed beta, a planned game or a game idea in the README, not under "What is coming" either. The exception is a released game that the owner has taken back to beta or closed beta (rule 4 of `game-modules.md`): what the README keeps about it needs a note that says which.
3. **Publishing a game updates the README in the same pull request** that sets `stage()` to `GameStage::Released`: what the game is, how many can play, one real picture of a match and a link to its document. The document and its pictures move there from the module in that pull request (rule 7). Give every published game its place, and check that the text about Game Room as a whole is still true, such as how many games there are.
4. **The About text of the GitHub repository describes Game Room and names no game.** The same goes for its topics. Changing either needs the owner's yes.
5. **Every claim is checked** against the code or by running it: numbers, commands, links and pictures. Pictures show the real app with invented players. Artwork that is not in the app yet is called artwork in its caption.
6. **Links in the README to issues, pull requests and Actions are full addresses.** Relative ones break on branches with a slash in the name.
7. **Each game has one document for the people who play it**, and the README links to it instead of telling the rules.
    - **Where:** `docs/games/<slug>.md` for a game that is released, or that the owner has taken back (rule 2), with its pictures in `docs/images/`. Until the release it waits in the module: `app/Games/<StudlyName>/docs/<slug>.md`, with its pictures in `docs/images/` there. The README does not link to it then.
    - **Form:** the first line is `[Go back](<path to README.md>)`. Then `# <Name>` with what the game is, how many can play and its stage while it is not released, a real picture of a match, `## How to play`, `## The bots` (what each level does and does not do, and what happens when a person is away), sections of the game's own, and `## More` with a link to the changelog. Link to the changelog, never copy it.
    - **Language:** English only, like every document here. That new text exists in Swedish and English is the rule for text in the app.
    - `tests/Feature/Games/GameDocumentsTest.php` checks the links, the pictures, the first line and the place.
