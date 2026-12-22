import type { ComponentType } from 'react';
import type { Route, Station } from '@/types/game';

/** One finished game in the points over time. */
export type RecentGame = {
    /** As "15 Dec", with the year when it is not the current one. */
    date: string;
    score: number;
    /** Null for a game without places. */
    placement: number | null;
    isWin: boolean;
    leftEarly: boolean;
};

/** The numbers of the games with people, or of those against bots only. */
export type SplitStatistics = {
    games: number;
    wins: number;
    leftEarly: number;
    /** The latest wins in a row. */
    streak: number;
};

/** The points of one game, over the seats that have a score. */
export type Points = {
    total: number;
    best: number;
    /** Oldest first. */
    recent: RecentGame[];
};

export type Split = 'people' | 'bots';

/** A game with a finished seat that the reader may see. */
export type PlayedGame = {
    slug: string;
    name: string;
    /** Written as the date of a RecentGame. */
    lastPlayed: string;
} & Record<Split, Pick<SplitStatistics, 'games' | 'wins'>>;

/** Every route, also those that are no longer played, because finished games may have claimed them. */
export type ProfileMap = {
    stations: Station[];
    routes: (Route & { retired: boolean })[];
};

export type ProfileProps = {
    player: { handle: string; avatar: string | null };
    isOwner: boolean;
    isPublic: boolean;
    /** The game played latest comes first. */
    games: PlayedGame[];
    /** The game shown alone, or null for the view of all games. */
    selected: { slug: string; name: string } | null;
    /** Of the shown game, or of all games. */
    statistics: Record<Split, SplitStatistics>;
    /** Null when no game is shown, and per split when none of its games has a score. */
    points: Record<Split, Points | null> | null;
    /** What the shown game itself gives. Only its own profile.tsx knows the shape. */
    details: Record<string, unknown> | null;
    detailsFailed: boolean;
};

export type GamePartProps<TDetails = Record<string, unknown>> = {
    details: TDetails;
    /** The split shown now, which always has games. */
    split: Split;
    player: ProfileProps['player'];
    isOwner: boolean;
};

/** What a game's profile.tsx may export. All but the mark are drawn only when the game gives details. */
export type GameParts = {
    /** Fills the game's lid. */
    Mark?: ComponentType;
    /** In the header, only for the owner, instead of "Play". */
    Actions?: ComponentType<GamePartProps>;
    /** Under the game's name. */
    Showpiece?: ComponentType<GamePartProps>;
    /** Under the points. */
    Details?: ComponentType<GamePartProps>;
};
