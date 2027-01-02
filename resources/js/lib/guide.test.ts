import { describe, expect, it } from 'vite-plus/test';
import type { GameData, LegalAction } from '../types/game';
import {
    COACH_START,
    expectedAction,
    isBotsPlaying,
    isGuideOffered,
    markGuideOffered,
    nextBotPosition,
    playBot,
    pointerTargets,
    press,
    readOn,
    returnPath,
} from './guide';
import type { Coach, GuideScript } from './guide';

function position(
    version: number,
    legalActions: LegalAction[] = [],
    offeredTrips: string[] = [],
): GameData {
    return {
        version,
        legalActions,
        view: { offeredTrips },
    } as unknown as GameData;
}

const keepTrips: LegalAction[] = [
    { kind: 'keep_trips', tripIds: ['t02', 't05'] },
    { kind: 'keep_trips', tripIds: ['t02', 't32'] },
];
const claims: LegalAction[] = [
    { kind: 'draw_blind' },
    { kind: 'claim_route', routeId: 'a', type: '5', taxis: 1 },
    { kind: 'claim_route', routeId: 'a', type: '5', taxis: 0 },
];

/** Step 2 keeps trips, step 3 draws, step 4 claims and three bot actions follow. */
const script: GuideScript = {
    start: position(1, keepTrips, ['t02', 't05', 't32']),
    moves: {
        2: { action: 0, positions: [position(2, claims)] },
        3: {
            action: 2,
            positions: [position(3), position(4), position(5), position(6)],
        },
    },
};

const at = (step: number, shown = 0): Coach => ({
    step,
    shown,
    hasHint: false,
});

describe('press', () => {
    it('goes to the next step at once on the expected action', () => {
        expect(press(at(2), script, 0)).toEqual({
            step: 3,
            shown: 1,
            hasHint: false,
        });
    });

    it('shows the hint on another action and stays', () => {
        expect(press(at(2), script, 1)).toEqual({
            step: 2,
            shown: 0,
            hasHint: true,
        });
    });

    it('ignores presses in a step that waits for no move', () => {
        expect(press(COACH_START, script, 0)).toBe(COACH_START);
    });

    it('ignores presses while the bots play', () => {
        const playing = at(4, 1);

        expect(press(playing, script, 2)).toBe(playing);
    });
});

describe('the bots', () => {
    it('play one position after another after the person, then the step waits', () => {
        let coach = press(at(3, 1), script, 2);
        const shown: number[] = [];

        while (isBotsPlaying(coach, script)) {
            shown.push(nextBotPosition(coach, script)!.version);
            coach = playBot(coach);
        }

        expect(shown).toEqual([4, 5, 6]);
        expect(coach).toEqual(at(4, 4));
        expect(expectedAction(coach, script)).toBeNull();
    });

    it("have nothing to play after the person's only position", () => {
        const coach = press(at(2), script, 0);

        expect(isBotsPlaying(coach, script)).toBe(false);
        expect(expectedAction(coach, script)).toBe(2);
    });
});

describe('readOn', () => {
    it('goes to the next step without a hint', () => {
        expect(readOn({ step: 7, shown: 1, hasHint: true })).toEqual(at(8));
    });
});

describe('pointerTargets', () => {
    const ui = {
        sheet: null,
        isRouteListed: () => true,
        routeId: null,
        selectedTripIds: [],
    };

    it('points at the trips to tick or untick, then at the button', () => {
        expect(pointerTargets(at(2), script, script.start, ui)).toEqual([
            { trip: 't02' },
            { trip: 't05' },
        ]);
        expect(
            pointerTargets(at(2), script, script.start, {
                ...ui,
                selectedTripIds: ['t02', 't32'],
            }),
        ).toEqual([{ trip: 't05' }, { trip: 't32' }]);
        expect(
            pointerTargets(at(2), script, script.start, {
                ...ui,
                selectedTripIds: ['t05', 't02'],
            }),
        ).toEqual([{ action: 0 }]);
    });

    describe('for a claim', () => {
        const targets = (now: Partial<Parameters<typeof pointerTargets>[3]>) =>
            pointerTargets(at(3, 1), script, script.moves[2].positions[0], {
                ...ui,
                ...now,
            });

        it('points at "Routes", then the route, then the button that claims it', () => {
            expect(targets({})).toEqual(['routes']);
            expect(targets({ sheet: 'routes' })).toEqual([{ routeRow: 'a' }]);
            expect(targets({ routeId: 'a' })).toEqual([{ action: 2 }]);
        });

        it('points at "Show all" when the open list leaves the route out', () => {
            const isRouteListed = (id: string) => id !== 'a';

            expect(targets({ sheet: 'routes', isRouteListed })).toEqual([
                'show-all',
            ]);
            expect(targets({ isRouteListed })).toEqual(['routes']);
        });

        it('points at the cross of another open sheet', () => {
            expect(targets({ sheet: 'trips' })).toEqual(['close-sheet']);
            expect(targets({ sheet: 'log', routeId: 'a' })).toEqual([
                'close-sheet',
            ]);
        });

        it('points at the cross of the slip of another route', () => {
            expect(targets({ routeId: 'b' })).toEqual(['close-slip']);
        });
    });

    it('points at the cross of whatever lies over another move', () => {
        const drawing: GuideScript = {
            ...script,
            moves: { 2: { action: 0, positions: [] } },
        };
        const start = position(1, [{ kind: 'draw_blind' }]);

        expect(
            pointerTargets(at(2), drawing, start, { ...ui, sheet: 'trips' }),
        ).toEqual(['close-sheet']);
        expect(
            pointerTargets(at(2), drawing, start, { ...ui, routeId: 'a' }),
        ).toEqual(['close-slip']);
        expect(pointerTargets(at(2), drawing, start, ui)).toEqual([
            { action: 0 },
        ]);
    });

    it('points at nothing while nothing is expected', () => {
        expect(pointerTargets(COACH_START, script, script.start, ui)).toEqual(
            [],
        );
        expect(pointerTargets(at(4, 2), script, script.start, ui)).toEqual([]);
    });
});

describe('returnPath', () => {
    it('returns to a path of this site', () => {
        expect(
            returnPath(
                '/games/destination-goteborg/how-to-play?from=%2Fgames%2Fdestination-goteborg%2Frooms',
                '/games/destination-goteborg/play',
            ),
        ).toBe('/games/destination-goteborg/rooms');
    });

    it('keeps the path, search and hash, also from a full address of this site', () => {
        expect(
            returnPath(
                '/games/destination-goteborg/how-to-play?from=%2Fgames%2Fdestination-goteborg%2Frooms%3Fa%3D1%23b',
                '/games/destination-goteborg/play',
            ),
        ).toBe('/games/destination-goteborg/rooms?a=1#b');
        expect(
            returnPath(
                `/games/destination-goteborg/how-to-play?from=${encodeURIComponent('http://localhost/games/destination-goteborg/rooms')}`,
                '/games/destination-goteborg/play',
            ),
        ).toBe('/games/destination-goteborg/rooms');
    });

    it('falls back for a missing, foreign or broken address', () => {
        for (const from of [
            '',
            '?from=',
            '?from=%2F%2Fevil.example',
            '?from=https%3A%2F%2Fevil.example',
            '?from=%2F%5Cevil.example',
            '?from=games',
            '?from=%2F%09%2Fevil.example%2Fx',
            '?from=%2F%0A%2Fevil.example%2Fx',
            '?from=%2F%0D%2Fevil.example%2Fx',
            '?from=%2F%5C%2Fevil.example',
            '?from=%2F%5Cevil.example',
            '?from=%5Cevil.example',
            '?from=https%3A%2F%2Fevil.example%2Fx',
            '?from=javascript%3Aalert(1)',
            // What the address parser refuses.
            '?from=http%3A%2F%2F',
            '?from=https%3A%2F%2F%5B',
            '?from=%2F%2F%5B',
            '?from=https%3A%2F%2Fevil%3A99999%2F',
        ]) {
            expect(
                returnPath(
                    `/games/destination-goteborg/how-to-play${from}`,
                    '/games/destination-goteborg/play',
                ),
            ).toBe('/games/destination-goteborg/play');
        }
    });
});

describe('the offer flag', () => {
    function memoryStorage(): Storage {
        const items = new Map<string, string>();

        return {
            getItem: (key: string) => items.get(key) ?? null,
            setItem: (key: string, value: string) => items.set(key, value),
        } as unknown as Storage;
    }

    it('is absent until it is set, then stays', () => {
        const storage = memoryStorage();

        expect(isGuideOffered(storage)).toBe(false);
        markGuideOffered(storage);
        expect(isGuideOffered(storage)).toBe(true);
    });

    it('counts as set where the browser keeps nothing', () => {
        const broken = {
            getItem: () => {
                throw new Error('denied');
            },
            setItem: () => {
                throw new Error('denied');
            },
        } as unknown as Storage;

        expect(isGuideOffered(broken)).toBe(true);
        expect(isGuideOffered(undefined)).toBe(true);
        expect(() => markGuideOffered(broken)).not.toThrow();
    });
});
