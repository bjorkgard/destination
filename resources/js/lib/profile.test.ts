import { describe, expect, it } from 'vite-plus/test';
import type { RecentGame, SplitStatistics } from '../types/profile';
import {
    asksForOtherGame,
    chartPoints,
    claimTier,
    claimedRoutes,
    gameAddress,
    placeLabel,
    shownSplit,
    splitLine,
    tripShare,
    winRate,
} from './profile';

function split(games: number): SplitStatistics {
    return { games, wins: 0, leftEarly: 0, streak: 0 };
}

function game(score: number, extra: Partial<RecentGame> = {}): RecentGame {
    return {
        date: '15 Dec',
        score,
        placement: 2,
        isWin: false,
        leftEarly: false,
        ...extra,
    };
}

const map = {
    stations: [
        { id: 'a', name: 'Angered', x: 0, y: 0 },
        { id: 'b', name: 'Brunnsparken', x: 10, y: 0 },
        { id: 'c', name: 'Chalmers', x: 20, y: 0 },
    ],
    routes: [
        {
            id: 'a-b',
            from: 'a',
            to: 'b',
            length: 1,
            type: null,
            parallel: null,
            retired: false,
        },
        {
            id: 'b-c',
            from: 'b',
            to: 'c',
            length: 1,
            type: '1' as const,
            parallel: null,
            retired: false,
        },
        {
            id: 'a-c',
            from: 'a',
            to: 'c',
            length: 2,
            type: null,
            parallel: null,
            retired: true,
        },
    ],
};

describe('splitLine', () => {
    it('names the kind of games that there are none of', () => {
        expect(splitLine(split(0), 'people')).toBe('No games with people');
        expect(splitLine(split(0), 'bots')).toBe('No games with bots only');
    });
});

describe('winRate', () => {
    it('gives whole percent of the games won', () => {
        expect(winRate({ games: 3, wins: 2 })).toBe('67%');
        expect(winRate({ games: 4, wins: 0 })).toBe('0%');
    });

    it('never rounds to 0% or 100% unless none or all were won', () => {
        expect(winRate({ games: 1000, wins: 1 })).toBe('1%');
        expect(winRate({ games: 1000, wins: 999 })).toBe('99%');
        expect(winRate({ games: 7, wins: 7 })).toBe('100%');
    });

    it('rounds half up without float error', () => {
        expect(winRate({ games: 200, wins: 29 })).toBe('15%');
        expect(winRate({ games: 8, wins: 1 })).toBe('13%');
    });

    it('gives a dash without games', () => {
        expect(winRate({ games: 0, wins: 0 })).toBe('–');
    });
});

describe('claimTier', () => {
    it('groups the times a route was claimed', () => {
        expect([0, 1, 2, 3, 4, 9, 10, 250].map(claimTier)).toEqual([
            0, 1, 2, 2, 3, 3, 4, 4,
        ]);
    });
});

describe('shownSplit', () => {
    it('shows games with people first, when there are any', () => {
        expect(shownSplit({ people: split(1), bots: split(30) }, null)).toBe(
            'people',
        );
        expect(shownSplit({ people: split(0), bots: split(30) }, null)).toBe(
            'bots',
        );
    });

    it('shows the choice, or the other split when the choice has no games', () => {
        expect(shownSplit({ people: split(1), bots: split(30) }, 'bots')).toBe(
            'bots',
        );
        expect(shownSplit({ people: split(1), bots: split(0) }, 'bots')).toBe(
            'people',
        );
        expect(shownSplit({ people: split(0), bots: split(2) }, 'people')).toBe(
            'bots',
        );
    });
});

describe('gameAddress', () => {
    it('stays on the address the reader is on, and changes only the game', () => {
        expect(gameAddress('/profile', 'harbour-lights')).toBe(
            '/profile?game=harbour-lights',
        );
        expect(gameAddress('/players/%C3%A5sa?game=old', 'new')).toBe(
            '/players/%C3%A5sa?game=new',
        );
        expect(gameAddress('/players/anna?game=old', null)).toBe(
            '/players/anna',
        );
    });
});

describe('asksForOtherGame', () => {
    it.each([
        ['/players/anna', null, false],
        ['/players/anna?game=', null, false],
        ['/players/anna?game[]=harbour-lights', null, false],
        ['/players/anna?game=harbour-lights', 'harbour-lights', false],
        ['/players/anna?game=harbour-lights', null, true],
        ['/players/anna?game=harbour-lights', 'four-suits', true],
    ])('for %s with %s shown is %s', (url, slug, expected) => {
        expect(asksForOtherGame(url, slug)).toBe(expected);
    });
});

describe('tripShare', () => {
    it('gives the whole percent of trips completed, or null without trips', () => {
        expect(tripShare(2, 1)).toBe(67);
        expect(tripShare(0, 3)).toBe(0);
        expect(tripShare(0, 0)).toBeNull();
    });
});

describe('placeLabel', () => {
    it('gives the placement, or that the player left', () => {
        expect(placeLabel(game(10, { placement: 1 }))).toBe('1st');
        expect(placeLabel(game(10, { placement: 1, leftEarly: true }))).toBe(
            'Left',
        );
    });

    it('gives a dash for a game without places', () => {
        expect(placeLabel(game(10, { placement: null }))).toBe('–');
    });
});

describe('claimedRoutes', () => {
    it('lists the most claimed first, then by the names of the ends', () => {
        expect(
            claimedRoutes({ 'b-c': 2, 'a-c': 5, 'a-b': 2 }, map).map(
                ({ route, count }) => [route.id, count],
            ),
        ).toEqual([
            ['a-c', 5],
            ['a-b', 2],
            ['b-c', 2],
        ]);
    });
});

describe('chartPoints', () => {
    it('spreads the games from start to end, the best at the top', () => {
        const chart = chartPoints([game(10), game(30), game(20)]);

        expect(chart.points.map(({ x, y }) => [x, y])).toEqual([
            [0, 100],
            [50, 0],
            [100, 50],
        ]);
        expect(chart).toMatchObject({ top: 30, bottom: 10, zero: null });
    });

    it('keeps zero in view and marks it when a score is negative', () => {
        const chart = chartPoints([game(-10), game(-30)]);

        expect(chart).toMatchObject({ top: 0, bottom: -30, zero: 0 });
        expect(chart.points.map(({ y }) => y)).toEqual([(10 / 30) * 100, 100]);
    });

    it('puts equal scores in the middle', () => {
        expect(
            chartPoints([game(5), game(5)]).points.map(({ y }) => y),
        ).toEqual([50, 50]);
    });
});
