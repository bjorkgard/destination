import { describe, expect, it } from 'vite-plus/test';
import type { EventData, Match, MatchEvent } from '../types';
import {
    cardMoves,
    chainTime,
    numbersOf,
    spreadOf,
    stagesOf,
    wayOfPiece,
} from './chain';
import type { Stage } from './chain';
import { event, saved } from './saved.test-helper';
import { linesOf } from './trips';

type Pieces = Match['pieces'];

const FULL = { ember: 3 };

/** A card that is turned. With 0 pieces the city was full. */
const card = (cityId: string, pieces = 0, epidemic = false) =>
    event('city_infected', {
        cityId,
        fever: 'ember',
        pieces,
        epidemic,
        isProtected: false,
    });

const outbreak = (
    number: number,
    cityId: string,
    infected: string[],
    { waiting = [], ...rest }: Partial<EventData['outbreak']> = {},
) =>
    event('outbreak', {
        cityId,
        fever: 'ember',
        number,
        infected,
        waiting,
        protected: [],
        ...rest,
    });

/** The position before and after, with what the events count apart from the pieces. */
function positions(from: Partial<Match>, to: Partial<Match>): [Match, Match] {
    const base = {
        outbreaks: 0,
        infectionDiscard: [],
        infectionDeckCount: 20,
        ...from,
    };

    return [
        saved('start', base).match,
        saved('start', { ...base, version: 9, ...to }).match,
    ];
}

const piecesOf = ({ start, end }: Stage) => [
    start.match.pieces,
    end.match.pieces,
];

const numbers = (shown: Stage['start']) => Object.fromEntries(shown.numbers);

describe('the stages of a chain', () => {
    it('are two for the saved chain, and the last has all that the match has', () => {
        const { match } = saved('chain-of-outbreaks');
        const before: Match = {
            ...match,
            pieces: { krakow: { glass: 3 }, prague: { glass: 3 } },
            outbreaks: 0,
            infectionDiscard: match.infectionDiscard.slice(0, -1),
            infectionDeckCount: 3,
        };
        const stages = stagesOf(before, match.events, match);

        expect(stages.map(({ outbreak: { cityId } }) => cityId)).toEqual([
            'krakow',
            'prague',
        ]);
        expect(stages.map(piecesOf)).toEqual([
            [
                before.pieces,
                {
                    ...before.pieces,
                    riga: { glass: 1 },
                    tashkent: { glass: 1 },
                },
            ],
            [stages[0].end.match.pieces, match.pieces],
        ]);
        expect(stages[1].end.match).toEqual(match);
    });

    it('are three in a row, where the marker goes with the city and a full city gets its number when it is hit', () => {
        const pieces = { halifax: FULL, havana: FULL, houston: FULL };
        const [before, match] = positions(
            { pieces, outbreaks: 3 },
            {
                pieces: {
                    ...pieces,
                    denver: { ember: 2 },
                    dublin: { ember: 1 },
                    'panama-city': { ember: 2 },
                },
                outbreaks: 6,
                infectionDiscard: ['halifax'],
                infectionDeckCount: 19,
            },
        );
        const stages = stagesOf(
            before,
            [
                card('halifax'),
                outbreak(4, 'halifax', ['denver', 'dublin'], {
                    waiting: ['havana', 'houston'],
                }),
                outbreak(5, 'havana', ['panama-city']),
                outbreak(6, 'houston', ['denver', 'panama-city']),
            ],
            match,
        );

        expect(stages.map(({ start }) => start.match.outbreaks)).toEqual([
            4, 5, 6,
        ]);
        expect(stages.map(({ end }) => end.match.pieces.denver)).toEqual([
            { ember: 1 },
            { ember: 1 },
            { ember: 2 },
        ]);
        expect(numbers(stages[0].start)).toEqual({ halifax: [4] });
        expect(numbers(stages[0].end)).toEqual({
            halifax: [4],
            havana: [5],
            houston: [6],
        });
    });

    it('have what happened between two chains when the next one starts, and no earlier', () => {
        const pieces = { halifax: FULL, anchorage: FULL, riga: { ember: 2 } };
        const [before, match] = positions(
            { pieces },
            {
                pieces: {
                    halifax: { ember: 2 },
                    anchorage: FULL,
                    riga: { ember: 1 },
                    denver: { ember: 1 },
                    sapporo: { ember: 1 },
                },
                outbreaks: 2,
                infectionDiscard: ['halifax', 'anchorage'],
                infectionDeckCount: 18,
            },
        );
        const between = [
            event('fever_treated', {
                seat: 1,
                cityId: 'halifax',
                fever: 'ember',
                pieces: 1,
            }),
            event('medic_cleared', {
                seat: 2,
                cityId: 'riga',
                fever: 'ember',
                pieces: 1,
            }),
            card('anchorage'),
        ];
        const stages = stagesOf(
            before,
            [
                card('halifax'),
                outbreak(1, 'halifax', ['denver']),
                ...between,
                outbreak(2, 'anchorage', ['sapporo']),
            ],
            match,
        );

        expect(stages[0].end.match.pieces.halifax).toEqual(FULL);
        expect(stages[1].start.match.pieces).toEqual({
            halifax: { ember: 2 },
            anchorage: FULL,
            riga: { ember: 1 },
            denver: { ember: 1 },
        });
        expect(stages[1].events).toEqual(between);
    });

    it('end with the 8th outbreak, which spreads nothing, and a full city that never broke out has no number', () => {
        const pieces = { halifax: FULL, havana: FULL, houston: FULL };
        const [before, match] = positions(
            { pieces, outbreaks: 6 },
            {
                pieces: { ...pieces, denver: { ember: 1 } },
                outbreaks: 8,
                infectionDiscard: ['halifax'],
                infectionDeckCount: 19,
            },
        );
        const stages = stagesOf(
            before,
            [
                card('halifax'),
                outbreak(7, 'halifax', ['denver'], {
                    waiting: ['havana', 'houston'],
                }),
                outbreak(8, 'havana', []),
                event('match_lost', { reason: 'outbreaks', cityId: 'havana' }),
            ],
            match,
        );

        expect(stages).toHaveLength(2);
        expect(stages[1].end.match.pieces).toEqual(match.pieces);
        expect(numbers(stages[1].end)).toEqual({ halifax: [7], havana: [8] });
    });

    it('have the cities that got a piece when the match is lost since no more were left', () => {
        const pieces = { halifax: FULL };
        const [before, match] = positions(
            { pieces },
            {
                pieces: { ...pieces, denver: { ember: 1 } },
                outbreaks: 1,
                infectionDiscard: ['halifax'],
                infectionDeckCount: 19,
            },
        );

        expect(
            stagesOf(
                before,
                [
                    card('halifax'),
                    outbreak(1, 'halifax', ['denver']),
                    event('match_lost', {
                        reason: 'pieces',
                        cityId: 'dublin',
                        fever: 'ember',
                        missing: 1,
                    }),
                ],
                match,
            ).map(piecesOf),
        ).toEqual([[pieces, match.pieces]]);
    });

    it('count the cures, the rate and the piles through an epidemic, a reshuffle and one more card', () => {
        const pieces = { halifax: { ember: 1 } };
        const [before, match] = positions(
            {
                pieces,
                infectionDiscard: ['riga', 'porto'],
                infectionStep: 3,
                infectionRate: 2,
            },
            {
                pieces: { halifax: FULL, denver: { ember: 2 } },
                outbreaks: 2,
                cured: ['moss'],
                infectionStep: 4,
                infectionRate: 3,
                infectionDiscard: ['halifax'],
                infectionDeckCount: 20,
            },
        );
        const stages = stagesOf(
            before,
            [
                event('infection_card_removed', { seat: 0, cityId: 'riga' }),
                event('cure_found', { seat: 0, fever: 'moss', cards: [] }),
                event('rate_increased', { step: 4, rate: 3 }),
                card('halifax', 2, true),
                outbreak(1, 'halifax', ['denver']),
                event('infection_shuffled', { cards: 2 }),
                card('halifax'),
                outbreak(2, 'halifax', ['denver']),
            ],
            match,
        );

        expect(
            stages.map(({ start: { match: shown } }) => ({
                cured: shown.cured,
                step: shown.infectionStep,
                rate: shown.infectionRate,
                used: shown.infectionDiscard,
                left: shown.infectionDeckCount,
            })),
        ).toEqual([
            {
                cured: ['moss'],
                step: 4,
                rate: 3,
                used: ['porto', 'halifax'],
                left: 19,
            },
            {
                cured: ['moss'],
                step: 4,
                rate: 3,
                used: ['halifax'],
                left: 20,
            },
        ]);
        expect(stages[0].start.match.pieces).toEqual({ halifax: FULL });
    });

    it('count a reshuffle of no cards as nothing', () => {
        const [before, match] = positions(
            { pieces: { halifax: FULL } },
            {
                pieces: { halifax: FULL, denver: { ember: 1 } },
                outbreaks: 1,
                infectionDiscard: ['halifax'],
                infectionDeckCount: 19,
            },
        );

        expect(
            stagesOf(
                before,
                [
                    event('infection_shuffled', { cards: 0 }),
                    card('halifax'),
                    outbreak(1, 'halifax', ['denver']),
                ],
                match,
            )[0].start.match,
        ).toMatchObject({
            infectionDiscard: ['halifax'],
            infectionDeckCount: 19,
        });
    });

    describe('are none', () => {
        const pieces: Pieces = { halifax: FULL };
        const after = {
            pieces: { ...pieces, denver: { ember: 1 } },
            outbreaks: 1,
            infectionDiscard: ['halifax'],
            infectionDeckCount: 19,
        };
        const events = [card('halifax'), outbreak(1, 'halifax', ['denver'])];
        const unknown = {
            sequence: 3,
            type: 'pieces_swapped',
            data: {},
        } as unknown as MatchEvent;

        it.each<[string, MatchEvent[], Partial<Match>]>([
            [
                'without an outbreak',
                [card('riga', 1)],
                {
                    pieces: { ...pieces, riga: { ember: 1 } },
                    infectionDiscard: ['riga'],
                    infectionDeckCount: 19,
                },
            ],
            [
                'after an event that the page does not know',
                [...events, unknown],
                { ...after, pieces: { ...pieces, porto: { ember: 1 } } },
            ],
            [
                'when an action was taken back',
                [event('action_taken_back', { seat: 0 }), ...events],
                after,
            ],
            ['when the track differs', events, { ...after, outbreaks: 2 }],
            [
                'when a pile differs',
                events,
                { ...after, infectionDeckCount: 18 },
            ],
            ['when a cure differs', events, { ...after, cured: ['glass'] }],
        ])('%s', (_, told, to) => {
            const [before, match] = positions({ pieces }, to);

            expect(stagesOf(before, told, match)).toEqual([]);
        });

        it('but not when a count of 0 is written in one of them', () => {
            const [before, match] = positions(
                { pieces },
                { ...after, pieces: { ...after.pieces, riga: { moss: 0 } } },
            );

            expect(stagesOf(before, events, match)).toHaveLength(1);
        });
    });
});

describe('the numbers of the cities', () => {
    /** Anchorage and then Vancouver on one card, and the other way round on the next. */
    const twoCards = [
        card('anchorage'),
        outbreak(1, 'anchorage', [], { waiting: ['vancouver'] }),
        outbreak(2, 'vancouver', []),
        card('vancouver'),
        outbreak(3, 'vancouver', [], { waiting: ['anchorage'] }),
        outbreak(4, 'anchorage', []),
    ];

    it('are all of them for a city that breaks out on two cards', () => {
        expect(Object.fromEntries(numbersOf(twoCards))).toEqual({
            anchorage: [1, 4],
            vancouver: [2, 3],
        });
    });

    it('come one at a time, and a full city gets that of its own card', () => {
        const pieces = { anchorage: FULL, vancouver: FULL };
        const [before, match] = positions(
            { pieces },
            {
                outbreaks: 4,
                infectionDiscard: ['anchorage', 'vancouver'],
                infectionDeckCount: 18,
            },
        );

        expect(
            stagesOf(before, twoCards, match).map(({ start, end }) => [
                numbers(start),
                numbers(end),
            ]),
        ).toEqual([
            [{ anchorage: [1] }, { anchorage: [1], vancouver: [2] }],
            [
                { anchorage: [1], vancouver: [2] },
                { anchorage: [1], vancouver: [2] },
            ],
            [
                { anchorage: [1], vancouver: [2, 3] },
                { anchorage: [1, 4], vancouver: [2, 3] },
            ],
            [
                { anchorage: [1, 4], vancouver: [2, 3] },
                { anchorage: [1, 4], vancouver: [2, 3] },
            ],
        ]);
    });
});

describe('the time', () => {
    it.each([
        [0, 0],
        [3, 2700],
        [5, 4500],
        [8, 4500],
    ])('of %i outbreaks is %i ms', (count, time) => {
        const events = Array.from({ length: count }, (_, index) =>
            outbreak(index + 1, 'riga', []),
        );

        expect(chainTime([card('riga'), ...events])).toBe(time);
    });
});

describe('a piece that goes along a link', () => {
    const { map } = saved('start');
    const { x, y } = map.cities.find(({ id }) => id === 'havana')!;
    const way = (ends: Parameters<typeof wayOfPiece>[2]) =>
        wayOfPiece('halifax', 'havana', ends, map);

    it('goes to each city that the outbreak hit, and ends as that city takes it', () => {
        const { data } = outbreak(1, 'halifax', ['denver'], {
            waiting: ['havana'],
            protected: ['dublin'],
        }) as Extract<MatchEvent, { type: 'outbreak' }>;

        expect(spreadOf(data)).toEqual([
            { cityId: 'denver', ends: 'lands' },
            { cityId: 'havana', ends: 'stops' },
            { cityId: 'dublin', ends: 'returns' },
        ]);
    });

    it('comes all the way to a city with room', () => {
        expect(way('lands').at(-1)).toMatchObject({
            x,
            y,
            opacity: 1,
            offset: 1,
        });
    });

    it('goes clear at the edge of a full city', () => {
        const end = way('stops').at(-1)!;

        expect(end).toMatchObject({ opacity: 0, offset: 1 });
        expect(Math.hypot(end.x - x, end.y - y)).toBeGreaterThan(20);
    });

    it('turns back at the edge of a protected city, to where it came from', () => {
        const points = way('returns');
        const nearest = Math.min(
            ...points.map((point) => Math.hypot(point.x - x, point.y - y)),
        );

        expect(points.at(-1)).toMatchObject({
            x: points[0].x,
            y: points[0].y,
            opacity: 1,
        });
        expect(nearest).toBeGreaterThan(20);
    });

    it('goes clear where its link leaves the map, and comes in on the other side', () => {
        const points = wayOfPiece('anchorage', 'sapporo', 'lands', map);
        const [out] = linesOf('anchorage', 'sapporo', map);

        expect(points.filter(({ opacity }) => opacity === 0)).toHaveLength(2);
        expect(points[out.length - 1].opacity).toBe(0);
    });
});

describe('the infection cards of an epidemic', () => {
    const used = ['riga', 'porto'];
    const shuffled = (cards: number) => event('infection_shuffled', { cards });
    const removed = (cityId: string) =>
        event('infection_card_removed', { seat: 0, cityId });
    const still = { isHit: false, returned: [] };

    it.each<[string, MatchEvent[], ReturnType<typeof cardMoves>]>([
        ['turns one', [card('perth', 3, true)], { isHit: true, returned: [] }],
        [
            'goes back on the deck with that one on top',
            [card('perth', 3, true), shuffled(3)],
            { isHit: true, returned: [...used, 'perth'] },
        ],
        [
            'goes back alone in an answer of its own, whatever is turned after it',
            [shuffled(2), card('cebu', 1)],
            { isHit: false, returned: used },
        ],
        [
            'leaves out a card that was removed before it',
            [removed('porto'), shuffled(1)],
            { isHit: false, returned: ['riga'] },
        ],
        [
            'shows the last one of two epidemics',
            [
                card('perth', 3, true),
                shuffled(3),
                card('cebu', 3, true),
                shuffled(1),
            ],
            { isHit: true, returned: ['cebu'] },
        ],
        [
            'shows the last one also when its card is not reshuffled yet',
            [card('perth', 3, true), shuffled(3), card('cebu', 3, true)],
            { isHit: true, returned: [] },
        ],
        ['does nothing for a card of the spread', [card('cebu', 1)], still],
        [
            'puts nothing back when no card was reshuffled',
            [removed('riga'), removed('porto'), shuffled(0)],
            still,
        ],
        [
            'does nothing when an action was taken back',
            [shuffled(2), event('action_taken_back', { seat: 0 })],
            still,
        ],
    ])('%s', (_, events, moves) => {
        expect(cardMoves(used, events)).toEqual(moves);
    });
});
