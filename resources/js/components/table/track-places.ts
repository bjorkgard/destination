export type TrackPlace = {
    seat: number;
    space: number;
    /** From the middle of the space, in rem. */
    x: number;
    y: number;
};

/** From one marker of the fan to the next, in rem. Five reach one rem outside their space, so the track needs that much room at its sides. */
const ACROSS = 0.5625;

/** How far each marker of the fan stands above or below the middle, in rem. */
const DOWN = 0.625;

/** The spaces are whole and begin at 0. */
export function lastSpace(highest: number): number {
    return Math.max(Math.floor(highest), 0);
}

/** Where each marker stands: on the last space its score has reached. Those on a shared space fan out in a zigzag, which is narrow enough to leave the next space alone. */
export function trackPlaces(
    players: readonly { seat: number; score: number }[],
    highest: number,
): TrackPlace[] {
    const spaceOf = (score: number) =>
        Math.min(lastSpace(score), lastSpace(highest));

    return players.map(({ seat, score }) => {
        const space = spaceOf(score);
        const sharing = players.filter(
            (player) => spaceOf(player.score) === space,
        );
        const index = sharing.findIndex((player) => player.seat === seat);
        const isAlone = sharing.length === 1;

        return {
            seat,
            space,
            x: (index - (sharing.length - 1) / 2) * ACROSS,
            y: isAlone ? 0 : DOWN * (index % 2 === 0 ? -1 : 1),
        };
    });
}
