import type { LobbyGame } from '@/types/lobby';

/**
 * The boxes in their order on the table. The first is the one under the lamp: the game with the running match that changed
 * latest, else the one with the open room that did, else the game played latest that can be opened, else the first by
 * name that can, else the first by name. The others follow by name.
 */
export function orderGames(
    games: LobbyGame[],
    /** The slugs of the played games, the latest first. */
    played: string[],
): LobbyGame[] {
    // Swedish in every language, because a game's name is not translated and the boxes keep their places.
    const byName = games.toSorted((a, b) => a.name.localeCompare(b.name, 'sv'));
    const open = byName.filter(({ address }) => address !== null);
    const latest = played.find((slug) =>
        open.some((game) => game.slug === slug),
    );
    const lit =
        latestChanged(byName, false) ??
        latestChanged(byName, true) ??
        open.find(({ slug }) => slug === latest) ??
        open.at(0) ??
        byName.at(0);

    return lit === undefined
        ? []
        : [lit, ...byName.filter((game) => game !== lit)];
}

/** The game whose running match changed latest, or whose room did. */
function latestChanged(
    games: LobbyGame[],
    isRoom: boolean,
): LobbyGame | undefined {
    return games
        .flatMap((game) =>
            game.openMatches
                .filter(({ roomCode }) => (roomCode !== null) === isRoom)
                .map(({ changedAt }) => ({ game, changedAt })),
        )
        .toSorted((a, b) => b.changedAt - a.changedAt)
        .at(0)?.game;
}
