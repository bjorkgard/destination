import type { PlayedGame, Split, SplitStatistics } from '@/types/profile';

/** A game that the visitor may see. */
export type LobbyGame = {
    slug: string;
    name: string;
    /** In the visitor's language, or in English without a text there. */
    description: string;
    version: string;
    isBeta: boolean;
    /** A date to read, never to compare. Null when the visitor has finished no match of it. */
    lastPlayed: string | null;
    /** The game's front page, or null when it has none now. */
    address: string | null;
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
