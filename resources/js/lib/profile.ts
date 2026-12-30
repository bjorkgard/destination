import { endsLabel, ordinal } from './game';
import type {
    ProfileMap,
    RecentGame,
    Split,
    SplitStatistics,
} from '@/types/profile';
import { t, tc } from './i18n';

/** The times a route was claimed from which each line on the map is thicker. */
const TIER_STARTS = [1, 2, 4, 10];

export type ClaimTier = 0 | 1 | 2 | 3 | 4;

export type ChartPoint = RecentGame & {
    /** Percent of the chart from the start. */
    x: number;
    /** Percent of the chart from the top. */
    y: number;
};

export function winRate({
    games,
    wins,
}: Pick<SplitStatistics, 'games' | 'wins'>): string {
    if (games === 0) {
        return '–';
    }

    // Integers, half up. Never 0% with a win or 100% with a loss.
    const percent = Math.floor((200 * wins + games) / (2 * games));

    return t(':percent%', {
        percent:
            wins > 0 && wins < games
                ? Math.min(99, Math.max(1, percent))
                : percent,
    });
}

/** The numbers of one split of a game on one line, or a sentence when it has none. */
export function splitLine(
    { games, wins }: Pick<SplitStatistics, 'games' | 'wins'>,
    split: Split,
): string {
    if (games === 0) {
        return split === 'people'
            ? t('No games with people')
            : t('No games with bots only');
    }

    return [
        tc(':count game|:count games', games),
        tc(':count win|:count wins', wins),
        winRate({ games, wins }),
    ].join(', ');
}

/** 0 for a route never claimed, up to 4 for one claimed 10 times or more. */
export function claimTier(count: number): ClaimTier {
    return TIER_STARTS.filter((start) => count >= start).length as ClaimTier;
}

/** The reader's choice when it has games, otherwise the split that has some. With people first until there is a choice. */
export function shownSplit(
    statistics: Record<Split, Pick<SplitStatistics, 'games'>>,
    choice: Split | null,
): Split {
    if (choice !== null && statistics[choice].games > 0) {
        return choice;
    }

    return statistics.people.games > 0 ? 'people' : 'bots';
}

/** The profile at the same address, with one game or, for null, with all of them. */
export function gameAddress(url: string, slug: string | null): string {
    const { pathname } = new URL(url, 'http://localhost');

    return slug === null
        ? pathname
        : `${pathname}?game=${encodeURIComponent(slug)}`;
}

/** Whether the address names a game that is not the one shown. An empty name or a list names none. */
export function asksForOtherGame(url: string, shown: string | null): boolean {
    const asked = new URL(url, 'http://localhost').searchParams.get('game');

    return asked !== null && asked !== '' && asked !== shown;
}

/** Whole percent, or null without trips. */
export function tripShare(completed: number, missed: number): number | null {
    const trips = completed + missed;

    return trips === 0 ? null : Math.round((completed / trips) * 100);
}

export function placeLabel({ placement, leftEarly }: RecentGame): string {
    if (leftEarly) {
        return t('Left');
    }

    return placement === null ? '–' : ordinal(placement);
}

/** The most claimed first, then by the names of the ends. */
export function claimedRoutes(
    claims: Record<string, number>,
    map: ProfileMap,
): { route: ProfileMap['routes'][number]; count: number }[] {
    return map.routes
        .filter((route) => claims[route.id] !== undefined)
        .map((route) => ({ route, count: claims[route.id] }))
        .sort(
            (a, b) =>
                b.count - a.count ||
                endsLabel(a.route, map).localeCompare(
                    endsLabel(b.route, map),
                    'sv',
                ) ||
                a.route.id.localeCompare(b.route.id),
        );
}

/** Where each game stands on the chart of points over time. A negative score keeps zero in view, and marks it. */
export function chartPoints(recent: RecentGame[]): {
    points: ChartPoint[];
    top: number;
    bottom: number;
    /** Percent from the top, or null when no score is negative. */
    zero: number | null;
} {
    const scores = recent.map(({ score }) => score);
    const bottom = Math.min(...scores);
    const top = bottom < 0 ? Math.max(...scores, 0) : Math.max(...scores);
    const yOf = (score: number) =>
        top === bottom ? 50 : ((top - score) / (top - bottom)) * 100;

    return {
        points: recent.map((game, index) => ({
            ...game,
            x: recent.length === 1 ? 50 : (index / (recent.length - 1)) * 100,
            y: yOf(game.score),
        })),
        top,
        bottom,
        zero: bottom < 0 ? yOf(0) : null,
    };
}
