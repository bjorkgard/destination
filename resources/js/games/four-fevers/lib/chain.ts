import type { EventData, Match, MatchEvent, WorldMap } from '../types';
import { RING, cityPictures } from './city-picture';
import type { PlacedObject } from './city-picture';
import type { Point } from './map-view';
import { cityOf, clearAtEdge, distance, linesOf, withOffsets } from './trips';

type Outbreak = EventData['outbreak'];

/** The numbers of the outbreak track on each city that broke out. */
export type Numbers = Map<string, number[]>;

/** A position, and the numbers that lie on its cities. */
export type Shown = { match: Match; numbers: Numbers };

/** One outbreak of an answer. */
export type Stage = {
    outbreak: Outbreak;
    /** What happened since the outbreak before, without this one. */
    events: MatchEvent[];
    /** Before its pieces go out. It has its number, and counts on the track. */
    start: Shown;
    /** When they have landed, and the full cities that it hit have their numbers. */
    end: Shown;
};

/**
 * How long one outbreak takes, and how long all of one answer can take, in milliseconds. SaveMatch.php has the same two
 * numbers, since a bot in a room waits for the chain.
 */
export const OUTBREAK_TIME = 900;
const LONGEST_CHAIN = 4_500;

/** Over how far a piece goes clear, in board units. */
const FADE = 27;

/** How long the outbreaks of these events take on the map, in milliseconds. */
export function chainTime(events: MatchEvent[]): number {
    return Math.min(LONGEST_CHAIN, OUTBREAK_TIME * outbreaksOf(events).length);
}

const outbreaksOf = (events: MatchEvent[]): Outbreak[] =>
    events.flatMap((event) => (event.type === 'outbreak' ? [event.data] : []));

/** What events can count forward. */
type Counts = Pick<
    Match,
    | 'pieces'
    | 'cured'
    | 'outbreaks'
    | 'infectionStep'
    | 'infectionRate'
    | 'infectionDiscard'
    | 'infectionDeckCount'
>;

/** All of a position that the stages of a chain count. */
export function countsOf({
    pieces,
    cured,
    outbreaks,
    infectionStep,
    infectionRate,
    infectionDiscard,
    infectionDeckCount,
}: Match): Counts {
    return {
        pieces,
        cured,
        outbreaks,
        infectionStep,
        infectionRate,
        infectionDiscard,
        infectionDeckCount,
    };
}

/**
 * The outbreaks that led from one position to the next, counted from the events. None without an outbreak, and none when
 * the count does not end in `match`, as after an event that this page does not know. So it can never show a wrong board.
 */
export function stagesOf(
    before: Match,
    events: MatchEvent[],
    match: Match,
): Stage[] {
    const stages: Stage[] = [];
    const marks = marksOf(events);
    const shown = (counts: Counts, hitters: number): Shown => ({
        match: { ...match, ...counts },
        numbers: grouped(
            marks.filter(
                ({ hitBy }, index) => index <= stages.length || hitBy < hitters,
            ),
        ),
    });
    let counts = countsOf(before);
    let since: MatchEvent[] = [];

    for (const event of events) {
        if (event.type === 'action_taken_back') {
            return [];
        }

        if (event.type !== 'outbreak') {
            counts = countEvent(counts, event);
            since.push(event);
            continue;
        }

        const { fever, number, infected } = event.data;
        const start = { ...counts, outbreaks: number };

        counts = infected.reduce(
            (sum, id) => withPieces(sum, id, fever, 1),
            start,
        );
        stages.push({
            outbreak: event.data,
            events: since,
            start: shown(start, stages.length),
            end: shown(counts, stages.length + 1),
        });
        since = [];
    }

    return isSame(counts, countsOf(match)) ? stages : [];
}

/** Every number of each city that broke out in these events. */
export const numbersOf = (events: MatchEvent[]): Numbers =>
    grouped(marksOf(events));

type Mark = {
    cityId: string;
    number: number;
    /** The place among the outbreaks of the one that hit this city when it was full, or Infinity for that of the card. */
    hitBy: number;
};

/** A full city that waits has no number before its own outbreak is known, since the match can end first. */
function marksOf(events: MatchEvent[]): Mark[] {
    /** The outbreaks of each infection card, in order. */
    const cards: Outbreak[][] = [[]];

    for (const event of events) {
        if (event.type === 'city_infected') {
            cards.push([]);
        } else if (event.type === 'outbreak') {
            cards.at(-1)!.push(event.data);
        }
    }

    return cards.flatMap((chain, index) => {
        const earlier = cards.slice(0, index).flat().length;

        return chain.map(({ cityId, number }) => {
            const hitter = chain.findIndex(({ waiting }) =>
                waiting.includes(cityId),
            );

            return {
                cityId,
                number,
                hitBy: hitter === -1 ? Infinity : earlier + hitter,
            };
        });
    });
}

function grouped(marks: Mark[]): Numbers {
    const numbers: Numbers = new Map();

    marks.forEach(({ cityId, number }) =>
        numbers.set(cityId, [...(numbers.get(cityId) ?? []), number]),
    );

    return numbers;
}

/** Every event but an outbreak. Those that change nothing of this are left out. */
function countEvent(counts: Counts, { type, data }: MatchEvent): Counts {
    const { infectionDiscard: used, infectionDeckCount: left } = counts;

    switch (type) {
        case 'city_infected':
            return {
                ...withPieces(counts, data.cityId, data.fever, data.pieces),
                infectionDiscard: [...used, data.cityId],
                infectionDeckCount: left - 1,
            };
        case 'fever_treated':
        case 'medic_cleared':
            return withPieces(counts, data.cityId, data.fever, -data.pieces);
        case 'cure_found':
            return { ...counts, cured: [...counts.cured, data.fever] };
        case 'rate_increased':
            return {
                ...counts,
                infectionStep: data.step,
                infectionRate: data.rate,
            };
        case 'infection_card_removed':
            return {
                ...counts,
                infectionDiscard: used.filter((id) => id !== data.cityId),
            };
        case 'infection_shuffled':
            return {
                ...counts,
                infectionDiscard: [],
                infectionDeckCount: left + data.cards,
            };
        default:
            return counts;
    }
}

/** Without a fever that is gone, and without a city that has none left, as the server sends it. */
function withPieces(
    counts: Counts,
    cityId: string,
    fever: Outbreak['fever'],
    more: number,
): Counts {
    const { [cityId]: here = {}, ...others } = counts.pieces;
    const { [fever]: had = 0, ...rest } = here;
    const city = had + more > 0 ? { ...rest, [fever]: had + more } : rest;

    return {
        ...counts,
        pieces:
            Object.keys(city).length > 0
                ? { ...others, [cityId]: city }
                : others,
    };
}

function isSame(one: Counts, other: Counts): boolean {
    const [first, second] = [one, other].map(({ pieces, cured, ...rest }) =>
        JSON.stringify([
            Object.entries(pieces)
                .flatMap(([cityId, fevers]) =>
                    Object.entries(fevers)
                        .filter(([, count]) => count > 0)
                        .map((fever) => [cityId, ...fever].join(' ')),
                )
                .toSorted(),
            cured.toSorted(),
            rest,
        ]),
    );

    return first === second;
}

/** What the infection cards do in an epidemic. A card of the spread is just there. */
export type CardMoves = {
    /** The one of the epidemic is turned. */
    isHit: boolean;
    /** The used cards that go back on the deck after that, the last one on top. */
    returned: string[];
};

/** Of two epidemics in the same answer only the last one shows. */
export function cardMoves(used: string[], events: MatchEvent[]): CardMoves {
    let moves: CardMoves = { isHit: false, returned: [] };
    let pile = used;

    for (const { type, data } of events) {
        switch (type) {
            case 'city_infected':
                pile = [...pile, data.cityId];

                // A card of the spread does not end a reshuffle, and the next epidemic does.
                if (data.epidemic || moves.returned.length === 0) {
                    moves = { isHit: data.epidemic, returned: [] };
                }

                break;
            case 'infection_card_removed':
                pile = pile.filter((id) => id !== data.cityId);
                break;
            case 'infection_shuffled':
                moves = {
                    isHit:
                        moves.isHit &&
                        moves.returned.length === 0 &&
                        pile.length > 0,
                    returned: pile,
                };
                pile = [];
                break;
            case 'action_taken_back':
                return { isHit: false, returned: [] };
            default:
                break;
        }
    }

    return moves;
}

/** What moves in the places round the map while that plays. */
export type BoardChange = {
    /** The position that they come from. */
    before: Match;
    cards: CardMoves;
    /** The share of its time that each thing gets. In a long chain it is less than 1. */
    share: number;
};

/** What a piece does where it comes: it lands, or stops at a full city, or returns from a protected one. */
type Ends = 'lands' | 'stops' | 'returns';

/** Where the pieces of an outbreak go, one along each link. */
export function spreadOf(outbreak: Outbreak): { cityId: string; ends: Ends }[] {
    const all = (cityIds: string[], ends: Ends) =>
        cityIds.map((cityId) => ({ cityId, ends }));

    return [
        ...all(outbreak.infected, 'lands'),
        ...all(outbreak.waiting, 'stops'),
        ...all(outbreak.protected, 'returns'),
    ];
}

/** A piece on its way from a city that breaks out. */
export type Traveller = {
    /** Where it goes. */
    cityId: string;
    /** How it looks all the way, in pixels from the middle of the city that it is in. */
    piece: PlacedObject;
    /** The object that it is when it has landed. Null for one that does not land. */
    landed: PlacedObject | null;
    way: ReturnType<typeof wayOfPiece>;
};

/** Every piece that goes out in an outbreak. One that lands has the body that it has there, so that it never changes. */
export function travellersOf(
    { outbreak, start, end }: Stage,
    map: WorldMap,
    scale: number,
): Traveller[] {
    const [before, after] = [start, end].map(({ match }) =>
        cityPictures({ match, map }, scale),
    );
    /** The new one of a fever is the first, as useMapMoves lands it. */
    const firstIn = (pictures: typeof before, cityId: string) =>
        pictures
            .get(cityId)!
            .objects.find(({ kind }) => kind === outbreak.fever);
    const own = firstIn(before, outbreak.cityId);

    if (own === undefined) {
        return [];
    }

    return spreadOf(outbreak).map(({ cityId, ends }) => {
        const landed =
            ends === 'lands' ? (firstIn(after, cityId) ?? null) : null;

        return {
            cityId,
            piece:
                landed === null
                    ? own
                    : inPlaceOf(
                          before
                              .get(outbreak.cityId)!
                              .objects.find(
                                  ({ name }) => name === landed.name,
                              ) ?? own,
                          landed,
                      ),
            landed,
            way: wayOfPiece(outbreak.cityId, cityId, ends, map),
        };
    });
}

/** An object where another one stands, and as large as that. */
function inPlaceOf(
    { x, y, size }: PlacedObject,
    object: PlacedObject,
): PlacedObject {
    const share = size / object.size;
    const { left, right, top, bottom } = object.body;

    return {
        ...object,
        x,
        y,
        size,
        body: {
            left: x + share * (left - object.x),
            right: x + share * (right - object.x),
            top: y + share * (top - object.y),
            bottom: y + share * (bottom - object.y),
        },
    };
}

/** The way of a piece to a linked city, in board units, with the share of the time at each point. */
export function wayOfPiece(
    from: string,
    to: string,
    ends: Ends,
    map: WorldMap,
): (Point & { opacity: number; offset: number })[] {
    const lines = clearAtEdge(linesOf(from, to, map), FADE);

    if (ends === 'lands') {
        return withOffsets(lines);
    }

    const goal = cityOf(to, map);
    const last = lines.at(-1)!;
    const inside = last.findIndex((point) => isInRing(point, goal));
    const short = last.slice(0, Math.max(2, inside));
    const edge = short.at(-1)!;

    return withOffsets(
        ends === 'stops'
            ? [
                  ...lines.slice(0, -1),
                  short.map((point) => ({
                      ...point,
                      opacity: Math.min(
                          point.opacity,
                          distance(point, edge) / FADE,
                      ),
                  })),
              ]
            : [
                  ...lines.slice(0, -1),
                  short,
                  short.toReversed(),
                  ...lines
                      .slice(0, -1)
                      .map((line) => line.toReversed())
                      .toReversed(),
              ],
    );
}

const isInRing = ({ x, y }: Point, city: Point) =>
    Math.hypot(
        (x - city.x - RING.x) / RING.across,
        (y - city.y - RING.y) / RING.down,
    ) < 1;
