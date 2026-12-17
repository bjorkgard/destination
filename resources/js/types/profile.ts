import type { Flight } from '@/lib/city/flight';
import type { Route, RouteType, Station } from '@/types/game';

/** One finished game in the points over time. */
export type RecentGame = {
    /** As "15 Dec". */
    date: string;
    score: number;
    placement: number;
    isWin: boolean;
    leftEarly: boolean;
};

/** The numbers of the games with people, or of those against bots only. */
export type SplitStatistics = {
    games: number;
    wins: number;
    leftEarly: number;
    totalPoints: number;
    /** Null without games. */
    bestScore: number | null;
    tripsCompleted: number;
    tripsMissed: number;
    longestRoute: number;
    /** Taxis never count. Null when no route type paid for anything. */
    favouriteType: { type: RouteType; cars: number } | null;
    streak: number;
    /** Oldest first. */
    recent: RecentGame[];
};

export type Split = 'people' | 'bots';

/** Every route, also those that are no longer played, because finished games may have claimed them. */
export type ProfileMap = {
    stations: Station[];
    routes: (Route & { retired: boolean })[];
};

export type ProfileProps = {
    player: { handle: string; avatar: string | null };
    isOwner: boolean;
    isPublic: boolean;
    statistics: Record<Split, SplitStatistics>;
    /** How many times each route was claimed over all games, by route ID. Unclaimed routes are left out. */
    claims: Record<string, number>;
    map: ProfileMap;
    /** The latest finished game with a route of 1 car or more, or null. */
    flight: Flight | null;
};
