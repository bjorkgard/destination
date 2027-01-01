/** A place that is printed on the board, in board units from the corner of the map. */
type BoardPlace = { x: number; y: number; width: number; height: number };

/**
 * Where the two decks and the five open cards lie on the board with the strip. resources/art/destination-goteborg/board.py
 * leaves them free, and board-names.test.ts keeps them clear of routes, stations, names and pins.
 */
export const PLACES = {
    cards: { x: 1084, y: 283, width: 188, height: 122 },
    trips: { x: 1084, y: 411, width: 188, height: 122 },
    open: { x: 966, y: 537, width: 309, height: 263 },
} satisfies Record<string, BoardPlace>;
