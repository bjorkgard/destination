import type { PlayedGame, Split, SplitStatistics } from '@/types/profile';

/** A match that the visitor has not finished, or a room that has not started. */
export type OpenMatch = {
    address: string;
    /** Null for a running match. */
    roomCode: string | null;
    /** Whether another person has a seat. */
    withPeople: boolean;
    /** How long ago it changed, in the visitor's language. */
    changed: string;
    /** The same moment in seconds, to compare. */
    changedAt: number;
};

/** A game that the visitor may see. */
export type LobbyGame = {
    slug: string;
    name: string;
    /** In the visitor's language, or in English without a text there. */
    description: string;
    version: string;
    stage: 'closed-beta' | 'beta' | 'released';
    /** A date to read, never to compare. Null when the visitor has finished no match of it. */
    lastPlayed: string | null;
    /** The game's front page, or null when it has none now. */
    address: string | null;
    /** Ten at most: the running matches first, then the rooms, the latest changed first. */
    openMatches: OpenMatch[];
};

/** The results of the account, or of this browser for a guest. */
export type LobbyStatistics = Record<
    Split,
    Pick<SplitStatistics, 'games' | 'wins'>
> & {
    /** The game played latest comes first. */
    played: Omit<PlayedGame, 'lastPlayed'>[];
};

export type LobbyProps = {
    games: LobbyGame[];
    /** Null without finished matches. */
    statistics: LobbyStatistics | null;
};
