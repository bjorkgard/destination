import { describe, expect, it } from 'vite-plus/test';
import type { Fever, LegalAction, Match, Table } from '../types';
import {
    airliftTo,
    answers,
    buildHere,
    cardsToTakeOut,
    cityMarks,
    cures,
    decidedPlace,
    discards,
    eventCities,
    eventsToFetch,
    grantIn,
    pawnsToAirlift,
    pawnsToMove,
    placeOf,
    placeOfCure,
    placeOfEvent,
    playableEvents,
    rows,
    trades,
    treatments,
    waysTo,
} from './choices';
import type { Decision, Place, RowName } from './choices';
import { SAVED, saved } from './saved.test-helper';

/** What the player means to do, and the place that the page would send for it. */
type Path = [meant: LegalAction, place: Place | null];

function pathsOfDecision(
    decision: Decision | null,
    meant: (option: string | null) => LegalAction,
): Path[] {
    if (decision === null) {
        return [];
    }

    return decision.options === null
        ? [[meant(null), decidedPlace(decision, null)]]
        : decision.options.map(({ id }) => [
              meant(id),
              decidedPlace(decision, id),
          ]);
}

/** All ways to move this pawn, from a press on each city. */
function pathsOfPawn({ match, map }: Table, pawn: number | null): Path[] {
    return map.cities.flatMap(({ id: cityId }) =>
        waysTo(match, cityId, pawn).flatMap((way) =>
            pathsOfDecision(way, (card) => ({
                kind: 'move',
                way: way.way,
                cityId,
                pawn,
                card,
                cost: card ?? way.cost,
            })),
        ),
    );
}

function pathsOfRow(table: Table, name: RowName): Path[] {
    const { match } = table;

    switch (name) {
        case 'treat':
            return treatments(match).map(({ fever, place }) => [
                { kind: 'treat', fever },
                place,
            ]);
        case 'share':
            return [
                ...trades(match).gives.flatMap(({ card, to }) =>
                    to.map(({ seat, place }): Path => [
                        {
                            kind: 'share_knowledge',
                            card,
                            giver: match.seat,
                            receiver: seat,
                        },
                        place,
                    ]),
                ),
                ...trades(match).takes.map(({ card, seat, place }): Path => [
                    {
                        kind: 'share_knowledge',
                        card,
                        giver: seat,
                        receiver: match.seat,
                    },
                    place,
                ]),
            ];
        case 'role':
            return match.seats[match.seat].role === 'contingency-planner'
                ? eventsToFetch(match).map(({ event, place }) => [
                      { kind: 'fetch_event', event },
                      place,
                  ])
                : pawnsToMove(match).flatMap((pawn) =>
                      pathsOfPawn(table, pawn),
                  );
        case 'move':
            return pathsOfPawn(table, null);
        case 'build':
            return pathsOfDecision(buildHere(match), (movedFrom) => ({
                kind: 'build_station',
                movedFrom,
            }));
        case 'cure':
            return cures(match).flatMap(({ fever, cards, count }) =>
                subsets(cards, count).map((paying): Path => [
                    {
                        kind: 'find_cure',
                        fever,
                        // As the server sorts them. The page may choose them in any order.
                        cards: paying.toSorted(),
                    },
                    placeOfCure(match, paying.toReversed()),
                ]),
            );
    }
}

function pathsOfEvents({ match, map }: Table): Path[] {
    const event = { pawn: null, cityId: null, movedFrom: null };

    return playableEvents(match).flatMap((name): Path[] => {
        switch (name) {
            case 'forecast':
            case 'one-quiet-night':
                return [
                    [
                        { ...event, kind: 'play_event', event: name },
                        placeOfEvent(match, name),
                    ],
                ];
            case 'airlift':
                return pawnsToAirlift(match).flatMap((pawn) =>
                    eventCities(match, name, pawn).map((cityId): Path => [
                        {
                            ...event,
                            kind: 'play_event',
                            event: name,
                            pawn,
                            cityId,
                        },
                        airliftTo(match, pawn, cityId),
                    ]),
                );
            case 'government-grant':
                return map.cities.flatMap(({ id: cityId }) =>
                    pathsOfDecision(grantIn(match, cityId), (movedFrom) => ({
                        ...event,
                        kind: 'play_event',
                        event: name,
                        cityId,
                        movedFrom,
                    })),
                );
            case 'resilient-population':
                return cardsToTakeOut(match).map(({ id, place }) => [
                    {
                        ...event,
                        kind: 'play_event',
                        event: name,
                        cityId: id,
                    },
                    place,
                ]);
        }
    });
}

/** Everything that the page can send in this position. */
function allPaths(table: Table): Path[] {
    const { match } = table;
    const answer = answers(match);

    return [
        ...rows(table)
            .filter(({ isUsable }) => isUsable)
            .flatMap(({ name }) => pathsOfRow(table, name)),
        ...pathsOfEvents(table),
        ...discards(match).map(({ id, place }): Path => [
            { kind: 'discard', card: id },
            place,
        ]),
        ...(answer === null
            ? []
            : ([
                  [{ kind: 'answer', isYes: true }, answer.yes],
                  [{ kind: 'answer', isYes: false }, answer.no],
              ] satisfies Path[])),
        ...(['pass', 'go_on', 'order_forecast', 'take_back'] as const).flatMap(
            (kind): Path[] =>
                placeOf(match, kind) === null
                    ? []
                    : [[{ kind }, placeOf(match, kind)]],
        ),
    ];
}

function subsets(cards: string[], count: number): string[][] {
    if (count === 0) {
        return [[]];
    }

    return cards.flatMap((card, index) =>
        subsets(cards.slice(index + 1), count - 1).map((rest) => [
            card,
            ...rest,
        ]),
    );
}

function texts(table: Table): Partial<Record<RowName, string | null>> {
    return Object.fromEntries(
        rows(table).map(({ name, isUsable, text }) => [
            name,
            isUsable ? `can: ${text}` : text,
        ]),
    );
}

/** A turn of the person with nothing to do but to move or stop, unless the test says more. */
function turn(changes: Partial<Match>, ...cards: string[]): Table {
    const { match, ...rest } = saved('scientist');
    const [own, other] = match.seats;

    return {
        ...rest,
        match: {
            ...match,
            seats: [{ ...own, role: 'medic', cards }, other],
            legalActions: [{ kind: 'pass' }],
            ...changes,
        },
    };
}

describe('every legal move', () => {
    it.each(SAVED)('can be reached, and nothing else: %s', (name) => {
        const table = saved(name);
        const { legalActions } = table.match;
        const paths = allPaths(table);
        const places = new Set(paths.map(([, place]) => place));

        for (const [meant, place] of paths) {
            expect(place).not.toBeNull();
            expect(legalActions[place!]).toEqual(meant);
        }

        expect([...places].toSorted((a, b) => a! - b!)).toEqual(
            legalActions.map((_, place) => place),
        );
    });

    it('is of all 13 kinds in the saved answers', () => {
        const kinds = SAVED.flatMap((name) =>
            saved(name).match.legalActions.map(({ kind }) => kind),
        );

        expect(new Set(kinds).size).toBe(13);
    });
});

describe('the six rows', () => {
    it('stand in one order, with a row for the roles that have one', () => {
        const names = (name: string) =>
            rows(saved(name)).map((row) => row.name);

        expect(names('dispatcher')).toEqual([
            'treat',
            'share',
            'role',
            'move',
            'build',
            'cure',
        ]);
        expect(names('researcher')).not.toContain('role');
    });

    it.each(['draw', 'over-the-limit', 'turn-of-bot', 'asked-to-move', 'won'])(
        'are not there when the person has no action to take: %s',
        (name) => {
            expect(rows(saved(name))).toEqual([]);
        },
    );

    it('say what each costs or gives when it can be used', () => {
        expect(texts(saved('operations-expert'))).toEqual({
            treat: 'can: 2 fevers in Göteborg',
            share: 'can: Give the Göteborg card',
            role: 'can: Any city card, once a turn',
            move: 'can: Your Göteborg card takes you anywhere',
            build: 'There is one here already',
            cure: 'You have 2 of 5 Glass cards',
        });
        expect(texts(saved('six-stations')).build).toBe('can: No card needed');
        expect(texts(saved('stored-event')).build).toBe(
            'can: Costs the Riga card',
        );
        expect(texts(saved('dispatcher'))).toMatchObject({
            role: 'can: null',
            move: 'can: Press a city on the map',
        });
        expect(texts(saved('contingency-planner'))).toMatchObject({
            share: 'can: Take the Göteborg card',
            role: 'can: 2 among the used cards',
        });
        expect(texts(saved('six-cards-for-cure')).cure).toBe(
            'can: You have 6 Glass cards',
        );
        expect(texts(saved('scientist')).cure).toBe(
            'can: You have 5 Moss cards',
        );
    });

    it('name the trades of the Researcher', () => {
        expect(texts(saved('researcher')).share).toBe(
            'can: Give any city card',
        );
        expect(texts(saved('beside-researcher')).share).toBe(
            "can: Ask for any of Ingrid's cards",
        );
    });

    it('say why nothing can be treated, shared or built', () => {
        expect(texts(turn({}))).toMatchObject({
            treat: 'No fever here',
            share: 'Nobody else is here',
            build: 'There is one here already',
        });
        expect(texts(turn({ stations: [] })).build).toBe(
            'You need the Göteborg card',
        );
    });

    it('say why nobody has a card to share', () => {
        const table = turn({});
        const beside = (role: 'medic' | 'researcher') =>
            texts({
                ...table,
                match: {
                    ...table.match,
                    seats: table.match.seats.map((seat, index) =>
                        index === 1
                            ? { ...seat, role, cityId: 'goteborg' }
                            : seat,
                    ),
                },
            }).share;

        expect(beside('medic')).toBe('No one here has the Göteborg card');
        expect(beside('researcher')).toBe('No one here has a card to give');
    });

    it('say why a role cannot do its own action', () => {
        const as = (
            role: 'operations-expert' | 'contingency-planner',
            changes: Partial<Match>,
            ...cards: string[]
        ) => {
            const table = turn(changes, ...cards);
            table.match.seats[0].role = role;

            return texts(table).role;
        };

        expect(as('operations-expert', { isStationFlightUsed: true })).toBe(
            'Used this turn',
        );
        expect(as('operations-expert', { stations: [] })).toBe(
            'You need a station here',
        );
        expect(as('operations-expert', {}, 'airlift')).toBe(
            'You have no city card',
        );
        expect(as('contingency-planner', {})).toBe(
            'No event among the used cards',
        );
        expect(texts(saved('stored-event')).role).toBe(
            'Your card has one already',
        );
    });

    it('say why there is no cure', () => {
        const four = ['accra', 'dakar', 'tunis', 'luanda'];
        const cure = (changes: Partial<Match>, ...cards: string[]) =>
            texts(turn(changes, ...cards)).cure;

        expect(cure({}, ...four)).toBe('You have 4 of 5 Moss cards');
        expect(cure({ stations: [] }, ...four, 'nairobi')).toBe(
            'You need a station here',
        );
        expect(cure({ cured: ['moss'] }, ...four, 'nairobi', 'riga')).toBe(
            'Moss is cured already',
        );
        // The most cards are of a fever that is cured, but another one can still be worked for.
        expect(cure({ cured: ['moss'] }, ...four, 'riga')).toBe(
            'You have 1 of 5 Glass cards',
        );
        expect(cure({ cured: ['moss'] }, ...four)).toBe(
            'Moss is cured already',
        );
        expect(cure({}, 'airlift')).toBe('You have no city card');
    });

    it('count to 4 for the Scientist, as the server does', () => {
        const table = turn({}, 'accra', 'dakar', 'tunis');
        table.match.seats[0].role = 'scientist';

        expect(texts(table).cure).toBe('You have 3 of 4 Moss cards');
        expect(cures(saved('scientist').match)[0].count).toBe(4);
    });
});

describe('the ways to a city', () => {
    it('stand with the cheapest first, and name the card that each takes', () => {
        const { match } = saved('operations-expert');
        const ways = (cityId: string, pawn: number | null = null) =>
            waysTo(match, cityId, pawn).map(({ way, cost }) => [way, cost]);

        expect(ways('riga')).toEqual([
            ['direct-flight', 'riga'],
            ['charter-flight', 'goteborg'],
            ['station-flight', null],
        ]);
        expect(ways('hanoi')[0]).toEqual(['shuttle-flight', null]);
        expect(ways('helsinki')[0]).toEqual(['drive-or-ferry', null]);
        expect(ways('goteborg')).toEqual([]);
    });

    it('take the card of the city that the pawn of another leaves', () => {
        const { match } = saved('dispatcher');

        expect(
            waysTo(match, 'cebu', 1).map(({ way, cost }) => [way, cost]),
        ).toEqual([['charter-flight', 'porto']]);
        expect(
            waysTo(match, 'porto', null).map(({ way, cost }) => [way, cost]),
        ).toEqual([
            ['to-pawn', null],
            ['direct-flight', 'porto'],
        ]);
    });

    it('have a mark only when they are free or take the card of the goal', () => {
        const marks = cityMarks(saved('operations-expert').match, null);

        expect(Object.fromEntries(marks)).toEqual({
            helsinki: 'free',
            reykjavik: 'free',
            rotterdam: 'free',
            hanoi: 'free',
            tunis: 'free',
            riga: 'card',
        });
        expect(cityMarks(saved('dispatcher').match, null).get('porto')).toBe(
            'card',
        );
    });
});

describe('a choice that costs something', () => {
    it('has no place before the card for the station flight is chosen, also with one card', () => {
        const { match } = saved('operations-expert');
        const flight = waysTo(match, 'cebu').at(-1)!;
        const withOne = waysTo(
            {
                ...match,
                legalActions: match.legalActions.filter(
                    (action) =>
                        action.kind === 'move' && action.card === 'riga',
                ),
            },
            'cebu',
        )[0];

        expect(flight.options?.map(({ id }) => id)).toEqual([
            'goteborg',
            'riga',
        ]);
        expect(decidedPlace(flight, null)).toBeNull();
        expect(decidedPlace(flight, 'hanoi')).toBeNull();
        expect(withOne.options).toHaveLength(1);
        expect(decidedPlace(withOne, null)).toBeNull();
    });

    it.each([
        ['to build', buildHere],
        ['for Government Grant', (match: Match) => grantIn(match, 'reykjavik')],
    ])('has no place before the station that moves is chosen: %s', (_, of) => {
        const { match } = saved('six-stations');
        const decision = of(match)!;

        expect(decision.options?.map(({ id }) => id)).toEqual(match.stations);
        expect(decidedPlace(decision, null)).toBeNull();
    });

    it('has a place at once while a station is left', () => {
        const { match } = saved('researcher');

        expect(decidedPlace(grantIn(match, 'cebu')!, null)).not.toBeNull();
        expect(grantIn(match, 'goteborg')).toBeNull();
    });

    it('starts a cure with the first cards that can pay, and waits for the right number', () => {
        const { match } = saved('six-cards-for-cure');
        const [{ cards, chosen, count }] = cures(match);

        expect(cards).toEqual(match.seats[0].cards);
        expect(count).toBe(5);
        expect(chosen).toEqual(cards.slice(0, 5));
        expect(placeOfCure(match, chosen)).toBe(
            match.legalActions.findIndex(({ kind }) => kind === 'find_cure'),
        );
        expect(placeOfCure(match, cards.slice(1))).not.toBeNull();
        expect(placeOfCure(match, cards.slice(2))).toBeNull();
        expect(placeOfCure(match, cards)).toBeNull();
    });

    it('sends a Forecast of three cards from one place', () => {
        const { match } = saved('forecast-of-three');

        expect(match.forecast).toHaveLength(3);
        expect(placeOf(match, 'order_forecast')).toBe(0);
    });
});

describe('treatments', () => {
    const takes = (name: string): Partial<Record<Fever, [number, number]>> =>
        Object.fromEntries(
            treatments(saved(name).match).map(({ fever, takes, pieces }) => [
                fever,
                [takes, pieces],
            ]),
        );

    it('take one piece, all of a cured fever, and all for the Medic', () => {
        expect(takes('six-cards-for-cure')).toEqual({
            glass: [1, 3],
            moss: [2, 2],
            static: [1, 1],
        });
        expect(takes('beside-researcher')).toEqual({
            glass: [3, 3],
            static: [1, 1],
        });
    });
});
