# T47: the city network of Four Fevers becomes checked data

Task T47, issue [#108](https://github.com/bjorkgard/destination/issues/108). Branch `feat/city-network`.

## ELI5

The world map of Four Fevers is only words in two documents today. The rules list 48 cities, how many people live there, and 90 links. The table design says where each city lies on the board, and on which side of it the name stands.

A computer cannot play from a document. So we write the same facts once in a data file, and add a little code that reads it.

Then we add tests. They check that the map is fair to play on: twelve cities in each region, no dead ends, and no city that is cut off if one link goes away. They also compare the file with the two documents you approved, so a typing mistake is caught.

Nothing on the screen changes. The next task, T48, uses the file to move pawns.

## Before → after

| Before                                                                | After                                                                                      |
| --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| Cities, populations and links are a table and two lists in `rules.md` | They are also in `resources/games/four-fevers/map.json`                                    |
| Places on the board are a table in `table-design.md`                  | They are in the same file, with the curve, the three edge links and the place of each name |
| No code knows the map                                                 | `CityMap` gives a city, its links and its neighbours                                       |
| A mistake in the documents would be found by eye                      | A test fails                                                                               |
| Four Fevers 1.0.0                                                     | 1.1.0, still in closed beta and still not playable                                         |

## Why it matters

T48 to T52 (the engine, the bot and the simulator) and T55 (the board) all need the map. With one file, the server and the page can never disagree about which cities are linked.

## What caused this work

T46, the empty module, is merged, so nothing blocks T47. It is the next task of Phase 8 in `TODOS.md`.

## Big decisions

1. **The page gets the map from the server, not by importing the file.** Pick: yes, and the sending itself comes in T55, the first page that draws a map. It is how Destination Göteborg does it, in `GameController::show()`: once with the page, not again after each move. An import would also put the map in the built files, which are public, and a beta game never writes a public file (rule 4 of `game-modules.md`).
2. **A test compares the file with the two approved documents.** Pick: yes. "The data matches the approved rules" is the condition for being done, and 48 populations, 96 coordinates, 90 links and 210 name places are easy to mistype. The price: whoever changes the map later changes the document in the same pull request. That is already our rule for documents.
3. **The translated city names wait for T55.** Pick: yes. Ten names differ in Swedish, such as Aten and Kapstaden, and no code shows a name before T55. Where each name stands is in the file now, for English and Swedish, because section 16 of `table-design.md` gives that to T47.
4. **Version 1.1.0.** Pick: yes. Every change to a game module needs a new version, and this is an addition that changes no rule. Beta testers see the new number in the lobby and on the front page.
5. **Extra (recommended off): a test that no lines cross and none runs within 40 units of another city.** The design promises it, and it is true today: I measured it once with a script (no crossings, closest line 40.0). A test would guard it when T52 or T61 changes the map, for about 40 more lines of test code.
6. **Bigger outcome: none is worth it here.** What matters most is whether the map is fun to play on, and T52 measures that with thousands of matches.

## Implementation plan

The approved network exists only as text, and the engine needs it as data. The one idea is a JSON file in the game's own folder and a small read-only class, in the same shape as Destination Göteborg's `GameMap`. The parts added are one data file, five small PHP files and one test file. Nothing can be deleted: the documents stay as the approved source.

I ran a script over both documents first. The approved data already meets every condition of T47: 48 cities, twelve in each region, 48 different populations, 90 different links (46 land, 44 sea), 2 to 6 links for each city, and no single link whose loss cuts a city off. So nothing in the map has to change.

### Files

| File                                                  | Change                                                                 |
| ----------------------------------------------------- | ---------------------------------------------------------------------- |
| `resources/games/four-fevers/map.json`                | New. `cities` and `links`, see below                                   |
| `app/Games/FourFevers/Map/CityMap.php`                | New. `fromFile()`, `city($id)`, `linksOf($id)` and `neighboursOf($id)` |
| `app/Games/FourFevers/Map/City.php`, `Link.php`       | New. Read-only values. `Link::otherEnd($id)` as on `Route`             |
| `app/Games/FourFevers/Map/Region.php`, `LinkKind.php` | New. Enums: the four regions, and land or sea                          |
| `tests/Unit/Games/FourFevers/CityMapTest.php`         | New. See Tests                                                         |
| `app/Games/FourFevers/FourFevers.php`, `CHANGELOG.md` | 1.1.0                                                                  |
| `TODOS.md`                                            | T47 ticked                                                             |
| `graphify-out/`                                       | Rebuilt with `graphify update .`                                       |

`versionedPaths()` stays empty, because the version check already covers `resources/games/<slug>/`. `README.md` and the credits stay as they are: they are public, and the rules say that GeoNames goes in the credits at release.

### The file

```json
{
    "cities": [
        {
            "id": "kathmandu",
            "name": "Kathmandu",
            "region": "asia-and-the-pacific",
            "population": 1442271,
            "x": 848,
            "y": 363,
            "labels": {
                "0.55": { "side": "s", "push": 0.5 },
                "0.60": { "side": "s", "push": 0.5 },
                "0.70": { "side": "s", "push": 0.5 },
                "0.75": { "side": "s", "push": 0.5 }
            },
            "swedishLabels": {
                "0.75": { "side": "n", "push": 0.5 }
            }
        }
    ],
    "links": [
        { "from": "goteborg", "to": "rotterdam", "kind": "land" },
        {
            "from": "vancouver",
            "to": "panama-city",
            "kind": "sea",
            "curve": [70, 431.5]
        },
        {
            "from": "anchorage",
            "to": "sapporo",
            "kind": "sea",
            "edges": [
                [0, 119],
                [1200, 257]
            ]
        }
    ]
}
```

- An ID is the English name in small letters a to z, with hyphens for spaces: `panama-city`, `krakow`. Saved matches will hold these IDs, so they stay the same from T54 on.
- A link is written once and works both ways. `curve` is the control point. `edges` has the point at the edge for `from`, then for `to`. Without either, the line is straight.
- `labels` says where the name stands at the four scales of the design: the side, and how far it is pushed along it. `"twoLines": true` and `"free": true` stand only where the table says so. `swedishLabels` holds the 18 places that differ in Swedish, and is left out for other cities.
- Regions: `americas`, `europe`, `africa-and-the-gulf`, `asia-and-the-pacific`. The fever of a region is not here, because chance decides it in each match (R3.1).

### Steps

1. Write the tests and see them fail.
2. Write the file from the two documents, then the classes. See the tests pass.
3. Version, changelog, `TODOS.md`, Pint, the code graph.
4. Commit, then run `games:sync` on the local database, `games:sync --check`, `games:check-versions` and the whole test suite. The deploy already runs `games:sync`.

### Failures

| What can fail                                            | What happens                                                                             |
| -------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| A mistyped population, place or link                     | The comparison with the documents fails and names the city or link                       |
| Two cities with one ID, a link to a city that is missing | `CityMap` refuses the file with a message that names it                                  |
| The file is missing or is not JSON                       | `CityMap` throws an error that names the file. No page loads the map yet, so none breaks |
| An unknown region or kind                                | The enum refuses it                                                                      |
| Code asks for a city that does not exist                 | An error that names the ID, as `GameMap` does                                            |

### Tests

All in one unit test file, on the real `map.json`:

- 48 cities, twelve in each region, and no two populations alike.
- Every link goes both ways: each end has the other as a neighbour. No link stands twice or joins a city to itself.
- Every city has 2 to 6 links.
- Every city can be reached with all links, and with any one of the 90 taken away.
- Cities, regions, populations and links, with land or sea, are those of section 14 in `rules.md`.
- Places, the curve and the three edge links are those of section 2 in `table-design.md`.
- The name places at all four scales, and the 18 other places in Swedish, are those of section 2 too.
- `CityMap` refuses two cities with one ID, a link to an unknown city, and a missing file.

### Prior art & build-vs-reuse

- **Q1, what exists:** `GameMap`, `Station` and `Route` in `app/Games/DestinationGoteborg/Map/`, with `GameMapTest` and `GoteborgMapTest`. No web search was made: the map, the places and the populations are our own approved data.
- **Q2, disposition:** `GameMap` is `adapt`: the same shape and errors, without lengths, trips and types. A graph library is `skip`: walking 90 links takes a few lines, and a new dependency needs approval.
- **Q3, strongest evidence against:** two games now have a similar map class. A shared one could come with a third game that needs it.
- **Q4, what the research changed:**

| Decision                           | Changed (yes/no) | Origin                   | Note                                                                                                                     |
| ---------------------------------- | ---------------- | ------------------------ | ------------------------------------------------------------------------------------------------------------------------ |
| The page gets it from the server   | yes              | internal peer/code audit | `GameController::show()` sends the map once, with the page and not after each move, and rule 4 forbids public beta files |
| No new entry in `versionedPaths()` | yes              | internal peer/code audit | `CheckGameVersions::ROOTS` already covers `resources/games/<slug>/`                                                      |

External decision shifts: 0

- **Q5, where it stopped:** one pass, two sources in this repository read, no search. Invariance check: would another pass flip a disposition, license constraint or architectural fork? no, because the data is approved and the pattern is in this repository.

### Alternatives

- **Reuse Destination Göteborg's `GameMap`.** No: it needs lengths, trips and vehicle types that this game lacks, and one game must not depend on another.
- **PHP arrays instead of JSON.** No: the task names `map.json`, and tests of the page can read JSON directly, as Destination Göteborg's do.
- **Database tables.** No: the map only changes with a release.
- **No checks in `CityMap`, only in the tests.** Close, but a second city with the same ID would silently replace the first. Two checks cost a few lines.

### Trade-offs

The map now stands in two places, the documents and the file. The test keeps them equal, but each change to the map must be made in both. The test also depends on how the tables in the documents are laid out, so a new layout there means a change in the test.

### What can't be undone

Nothing: no page, database or saved match uses the file yet, and the game is in closed beta. The city IDs become hard to change once T54 saves matches with them.

### What's still uncertain

Whether the map plays well. T52 measures it, and may change links then.

## Review record

- F1: fixed: the name places at the four scales and the 18 Swedish exceptions are now in `map.json` and in the comparison test. Only the translated names wait for T55.
- F2: fixed: step 4 runs `games:sync` before `games:sync --check`, and decision 4 says that testers see the new number in the lobby and on the front page.
- F3: fixed: the plan points to `GameController::show()`, which sends the map once with the page.
