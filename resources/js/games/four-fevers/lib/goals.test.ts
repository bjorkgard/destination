import { describe, expect, it } from 'vite-plus/test';
import { cityMarks, waysTo } from './choices';
import { cityGoals, pressCity } from './goals';
import type { Picked } from './moment';
import { saved } from './saved.test-helper';

const goals = (name: string, picked: Picked | null) =>
    cityGoals(saved(name).match, picked);

describe('the cities that a choice asks for', () => {
    it('are none in particular while nothing asks', () => {
        const { match } = saved('dispatcher');

        for (const picked of [
            null,
            { kind: 'actions' },
            { kind: 'role' },
            { kind: 'event', event: 'airlift', cityId: null },
        ] satisfies (Picked | null)[]) {
            expect(cityGoals(match, picked)).toBeNull();
        }
    });

    it('are those of the pawn that the Dispatcher has chosen', () => {
        const { match, map } = saved('dispatcher');
        const pawn = match.legalActions.flatMap((action) =>
            action.kind === 'move' && action.pawn !== null ? [action.pawn] : [],
        )[0];
        const found = cityGoals(match, { kind: 'role', pawn })!;

        expect([...found.keys()].toSorted()).toEqual(
            map.cities
                .map(({ id }) => id)
                .filter((id) => waysTo(match, id, pawn).length > 0)
                .toSorted(),
        );
        expect(
            [...cityMarks(match, pawn)].every(
                ([id, mark]) => found.get(id) === mark,
            ),
        ).toBe(true);
    });

    it("are those of the Operations Expert's flight, which takes a card", () => {
        const found = goals('operations-expert', { kind: 'role' })!;

        expect(found.size).toBeGreaterThan(40);
        expect(new Set(found.values())).toEqual(new Set(['card']));
    });

    it('are those of Airlift once the pawn is chosen, and of Government Grant at once', () => {
        expect(
            goals('stored-event', {
                kind: 'event',
                event: 'airlift',
                pawn: null,
                cityId: null,
            })!.size,
        ).toBe(47);
        expect(
            goals('researcher', {
                kind: 'event',
                event: 'government-grant',
                cityId: null,
            })!.size,
        ).toBe(47);
    });

    it('are the six stations while one of them must move', () => {
        const { match } = saved('six-stations');
        const all = match.stations.toSorted();

        expect(
            [...goals('six-stations', { kind: 'build' })!.keys()].toSorted(),
        ).toEqual(all);
        expect(
            [
                ...goals('six-stations', {
                    kind: 'event',
                    event: 'government-grant',
                    cityId: 'cebu',
                })!.keys(),
            ].toSorted(),
        ).toEqual(all);
    });
});

describe('a press on a city', () => {
    const press = (name: string, picked: Picked | null, cityId: string) =>
        pressCity(saved(name).match, picked, cityId);

    it('begins a move, or opens what can be done on the own city', () => {
        const { match } = saved('dispatcher');
        const own = match.seats[match.seat].cityId;

        expect(press('dispatcher', null, 'perth')).toEqual({
            picked: { kind: 'city', cityId: 'perth', pawn: null },
        });
        expect(press('dispatcher', { kind: 'treat' }, own)).toEqual({
            picked: { kind: 'actions' },
        });
    });

    it('shows the facts of the own city when nothing can be done there now', () => {
        const { match } = saved('turn-of-bot');
        const own = match.seats[match.seat].cityId;

        expect(press('turn-of-bot', null, own)).toEqual({
            picked: { kind: 'city', cityId: own, pawn: null },
        });
    });

    it('goes on with the choice that asks for it, and does nothing on another city', () => {
        const grant = {
            kind: 'event',
            event: 'government-grant',
            cityId: null,
        } satisfies Picked;

        expect(press('researcher', grant, 'cebu')).toEqual({
            picked: { ...grant, cityId: 'cebu' },
        });

        const station = saved('researcher').match.stations[0];

        expect(press('researcher', grant, station)).toBeNull();
        expect(press('operations-expert', { kind: 'role' }, 'cebu')).toEqual({
            picked: {
                kind: 'city',
                cityId: 'cebu',
                pawn: null,
                way: 'station-flight',
            },
        });
    });

    it("keeps the Dispatcher's chosen pawn when another city is pressed", () => {
        const { match, map } = saved('dispatcher');
        const pawn = match.legalActions.flatMap((action) =>
            action.kind === 'move' && action.pawn !== null ? [action.pawn] : [],
        )[0];
        const [first, second] = map.cities
            .map(({ id }) => id)
            .filter((id) => waysTo(match, id, pawn).length > 0);
        const chosen = {
            kind: 'city',
            cityId: first,
            pawn,
        } satisfies Picked;
        const moved = { picked: { ...chosen, cityId: second } };

        expect(press('dispatcher', chosen, second)).toEqual(moved);
        expect(
            press(
                'dispatcher',
                { kind: 'cities', cityIds: [second, first], before: chosen },
                second,
            ),
        ).toEqual(moved);
    });

    it("keeps the Dispatcher's chosen pawn when it must go there another way", () => {
        const { match, map } = saved('dispatcher');
        const pawn = match.legalActions.flatMap((action) =>
            action.kind === 'move' && action.pawn !== null ? [action.pawn] : [],
        )[0];
        const goal = map.cities
            .map(({ id }) => id)
            .find((id) => {
                const ways = waysTo(match, id, pawn);

                return (
                    ways.length > 0 &&
                    ways.every(({ way }) => way !== 'to-pawn')
                );
            })!;

        expect(
            press(
                'dispatcher',
                { kind: 'city', cityId: 'riga', pawn, way: 'to-pawn' },
                goal,
            ),
        ).toMatchObject({ picked: { kind: 'city', cityId: goal, pawn } });
    });

    it("keeps the Operations Expert's flight when another city is pressed", () => {
        const chosen = {
            kind: 'city',
            cityId: 'cebu',
            pawn: null,
            way: 'station-flight',
        } satisfies Picked;
        const moved = { picked: { ...chosen, cityId: 'dublin' } };

        expect(press('operations-expert', chosen, 'dublin')).toEqual(moved);
        expect(
            press(
                'operations-expert',
                { kind: 'cities', cityIds: ['dublin', 'cebu'], before: chosen },
                'dublin',
            ),
        ).toEqual(moved);
    });

    it('lets go of the pawn and the flight on a city that they cannot reach', () => {
        const { match, map } = saved('dispatcher');
        const pawn = match.legalActions.flatMap((action) =>
            action.kind === 'move' && action.pawn !== null ? [action.pawn] : [],
        )[0];
        const own = match.seats[match.seat].cityId;
        const far = map.cities
            .map(({ id }) => id)
            .find((id) => id !== own && waysTo(match, id, pawn).length === 0)!;

        expect(
            press('dispatcher', { kind: 'city', cityId: own, pawn }, far),
        ).toEqual({ picked: { kind: 'city', cityId: far, pawn: null } });

        const expert = saved('operations-expert').match;
        const home = expert.seats[expert.seat].cityId;

        expect(
            press(
                'operations-expert',
                {
                    kind: 'city',
                    cityId: 'cebu',
                    pawn: null,
                    way: 'station-flight',
                },
                home,
            ),
        ).toEqual({ picked: { kind: 'actions' } });
    });

    it.each([
        ['stored-event', { event: 'airlift', pawn: null, cityId: 'perth' }],
        ['researcher', { event: 'government-grant', cityId: 'perth' }],
        ['six-stations', { event: 'government-grant', cityId: 'cebu' }],
    ] as const)(
        'moves the event to that city when one was chosen before: %s, %o',
        (name, chosen) => {
            const event = { kind: 'event', ...chosen } satisfies Picked;
            const moved = { picked: { ...event, cityId: 'dublin' } };
            const asked = {
                kind: 'cities',
                cityIds: ['dublin', 'cebu'],
                before: event,
            } satisfies Picked;

            expect(press(name, event, 'dublin')).toEqual(moved);
            expect(press(name, asked, 'dublin')).toEqual(moved);
        },
    );

    it('keeps Government Grant on its city when the pressed one has a station', () => {
        const [station] = saved('researcher').match.stations;

        expect(
            press(
                'researcher',
                { kind: 'event', event: 'government-grant', cityId: 'cebu' },
                station,
            ),
        ).toBeNull();
    });

    it('chooses the station that moves', () => {
        const [station] = saved('six-stations').match.stations;

        expect(press('six-stations', { kind: 'build' }, station)).toEqual({
            choice: station,
        });
    });

    it('does nothing over the hand limit, except for an event that asks for a city', () => {
        const grant = {
            kind: 'event',
            event: 'government-grant',
            cityId: null,
        } satisfies Picked;
        const { match } = saved('researcher');
        const over = {
            ...match,
            legalActions: [
                ...match.legalActions.filter(
                    ({ kind }) => kind === 'play_event',
                ),
                { kind: 'discard' as const, card: 'riga' },
            ],
        };

        expect(pressCity(over, null, 'cebu')).toBeNull();
        expect(
            pressCity(
                over,
                { kind: 'event', event: 'airlift', cityId: null },
                'cebu',
            ),
            'before the pawn is chosen',
        ).toBeNull();
        expect(
            pressCity(
                over,
                { kind: 'cities', cityIds: ['cebu', 'hanoi'], before: grant },
                'cebu',
            ),
        ).toEqual({ picked: { ...grant, cityId: 'cebu' } });
    });
});
