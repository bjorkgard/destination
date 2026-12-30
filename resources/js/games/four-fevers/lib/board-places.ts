/** A place that is printed on the board, in board units from the corner of the map. */
export type BoardPlace = {
    x: number;
    y: number;
    width: number;
    height: number;
};

/**
 * Where the shared cards, the two tracks and the four fevers lie on the board. Each is one button, or four for the fevers,
 * and at least 44 px each way at 1143 x 710 px. map-view.test.ts keeps them clear of routes, cities and names.
 */
export const PLACES = {
    infectionCards: { x: 915, y: 10, width: 328, height: 107 },
    // Two units more than its print over it and under it, for the finger. Its left edge leaves room for Tashkent.
    rate: { x: 916, y: 119, width: 294, height: 76 },
    playerCards: { x: 1110, y: 350, width: 154, height: 234 },
    outbreaks: { x: -67, y: 383, width: 150, height: 240 },
    fevers: { x: 48, y: 740, width: 152, height: 152 },
} satisfies Record<string, BoardPlace>;
