import { t, tc } from '@/lib/i18n';
import type {
    EventCard,
    Fever,
    LegalAction,
    Match,
    MoveWay,
    Seat,
    Table,
} from '../types';
import { cardName, feverName } from './names';

/** A place in `legalActions`, which is all that the page sends. The page never works out by itself what is legal. */
export type Place = number;

/** A city, or its card, that can be chosen. */
export type Option = { id: string; place: Place };

/**
 * What a button sends. When a card or a station must be given up for it, `options` has each of them. The player always
 * chooses, also when there is only one, so there is no place until then.
 */
export type Decision =
    | { place: Place; options: null }
    | { place: null; options: Option[] };

type Listed<Kind extends LegalAction['kind']> = Extract<
    LegalAction,
    { kind: Kind }
> & { place: Place };

/** The first is the cheapest. */
const WAYS: MoveWay[] = [
    'drive-or-ferry',
    'shuttle-flight',
    'to-pawn',
    'direct-flight',
    'charter-flight',
    'station-flight',
];

/** Only for the text about a cure. The server decides, and a test compares the two. */
const CARDS_FOR_CURE_OF_SCIENTIST = 4;

/** The place that the button sends now. Null while something is left to choose. */
export function decidedPlace(
    { place, options }: Decision,
    chosen: string | null,
): Place | null {
    return place ?? options?.find(({ id }) => id === chosen)?.place ?? null;
}

/** The place of an action that needs no choice, or null when it cannot be done now. */
export function placeOf(
    match: Match,
    kind: 'pass' | 'go_on' | 'order_forecast' | 'take_back',
): Place | null {
    return actionsOfKind(match, kind)[0]?.place ?? null;
}

/** The two answers to a question to the person. */
export function answers(match: Match): { yes: Place; no: Place } | null {
    const [yes, no] = [true, false].map((isYes) =>
        actionsOfKind(match, 'answer').find((answer) => answer.isYes === isYes),
    );

    return yes && no ? { yes: yes.place, no: no.place } : null;
}

/** The cards that a hand over the limit can discard, one at a time. */
export function discards(match: Match): Option[] {
    return actionsOfKind(match, 'discard').map(({ card, place }) => ({
        id: card,
        place,
    }));
}

export type Way = { way: MoveWay; cost: string | null } & Decision;

/** Every way to move a pawn to the city, the cheapest first. A `cost` of null with options is one of those cards. */
export function waysTo(
    match: Match,
    cityId: string,
    pawn: number | null = null,
): Way[] {
    const moves = actionsOfKind(match, 'move').filter(
        (move) => move.cityId === cityId && move.pawn === pawn,
    );

    return WAYS.flatMap((way): Way[] => {
        const ofWay = moves.filter((move) => move.way === way);
        const decision = decisionOf(ofWay, ({ card }) => card);

        return decision === null
            ? []
            : [
                  {
                      way,
                      cost: decision.options === null ? ofWay[0].cost : null,
                      ...decision,
                  },
              ];
    });
}

/** The cities with a white ring: whole when the way is free, dashed when it takes the card of that city. */
export function cityMarks(
    match: Match,
    pawn: number | null = null,
): Map<string, 'free' | 'card'> {
    const goals = (...ways: MoveWay[]) =>
        actionsOfKind(match, 'move')
            .filter((move) => move.pawn === pawn && ways.includes(move.way))
            .map(({ cityId }) => cityId);

    return new Map([
        ...goals('direct-flight').map((id) => [id, 'card'] as const),
        // Last, so that a free way wins.
        ...goals('drive-or-ferry', 'shuttle-flight').map(
            (id) => [id, 'free'] as const,
        ),
    ]);
}

/** The pawns that the person can move now, by seat. Null is the own pawn. */
export function pawnsToMove(match: Match): (number | null)[] {
    return distinct(actionsOfKind(match, 'move').map(({ pawn }) => pawn));
}

export type Treatment = {
    fever: Fever;
    /** How many pieces go, of those in the city. */
    takes: number;
    pieces: number;
    place: Place;
};

export function treatments(match: Match): Treatment[] {
    const { role, cityId } = ownSeat(match);

    return actionsOfKind(match, 'treat').map(({ fever, place }) => {
        const pieces = match.pieces[cityId]?.[fever] ?? 0;
        const takesAll = role === 'medic' || match.cured.includes(fever);

        return { fever, takes: takesAll ? pieces : 1, pieces, place };
    });
}

export type Trades = {
    gives: { card: string; to: { seat: number; place: Place }[] }[];
    /** From the player in `seat`. */
    takes: { card: string; seat: number; place: Place }[];
};

export function trades(match: Match): Trades {
    const all = actionsOfKind(match, 'share_knowledge');
    const given = all.filter(({ giver }) => giver === match.seat);

    return {
        gives: distinct(given.map(({ card }) => card)).map((card) => ({
            card,
            to: given
                .filter((trade) => trade.card === card)
                .map(({ receiver, place }) => ({ seat: receiver, place })),
        })),
        takes: all
            .filter(({ giver }) => giver !== match.seat)
            .map(({ card, giver, place }) => ({ card, seat: giver, place })),
    };
}

/** What it takes to build where the own pawn stands. */
export function buildHere(match: Match): Decision | null {
    return decisionOf(
        actionsOfKind(match, 'build_station'),
        ({ movedFrom }) => movedFrom,
    );
}

export type Cure = {
    fever: Fever;
    /** How many cards it takes. */
    count: number;
    /** All cards that can pay, in the order of the hand. */
    cards: string[];
    /** Those that are chosen from the start. */
    chosen: string[];
};

export function cures(match: Match): Cure[] {
    const all = actionsOfKind(match, 'find_cure');
    const inHand = (cards: string[]) =>
        ownSeat(match).cards.filter((card) => cards.includes(card));

    return distinct(all.map(({ fever }) => fever)).map((fever) => {
        const ways = all.filter((cure) => cure.fever === fever);

        return {
            fever,
            count: ways[0].cards.length,
            cards: inHand(ways.flatMap(({ cards }) => cards)),
            chosen: inHand(ways[0].cards),
        };
    });
}

/** The cure that takes exactly these cards, in any order. Null while they are too few or too many. */
export function placeOfCure(match: Match, cards: string[]): Place | null {
    return (
        actionsOfKind(match, 'find_cure').find(
            (cure) =>
                cure.cards.length === cards.length &&
                cure.cards.every((card) => cards.includes(card)),
        )?.place ?? null
    );
}

/** The events among the used cards that can be put on the role card. */
export function eventsToFetch(
    match: Match,
): { event: EventCard; place: Place }[] {
    return actionsOfKind(match, 'fetch_event').map(({ event, place }) => ({
        event,
        place,
    }));
}

/** The events in the hand and on the role card that can be played now. */
export function playableEvents(match: Match): EventCard[] {
    return distinct(
        actionsOfKind(match, 'play_event').map(({ event }) => event),
    );
}

/** An event with no more to choose. */
export function placeOfEvent(
    match: Match,
    event: 'forecast' | 'one-quiet-night',
): Place | null {
    return eventsNamed(match, event)[0]?.place ?? null;
}

/** By seat. Null is the own pawn. */
export function pawnsToAirlift(match: Match): (number | null)[] {
    return distinct(eventsNamed(match, 'airlift').map(({ pawn }) => pawn));
}

export function airliftTo(
    match: Match,
    pawn: number | null,
    cityId: string,
): Place | null {
    return (
        eventsNamed(match, 'airlift').find(
            (event) => event.pawn === pawn && event.cityId === cityId,
        )?.place ?? null
    );
}

/** What it takes to place a station in the city with Government Grant. */
export function grantIn(match: Match, cityId: string): Decision | null {
    return decisionOf(
        eventsNamed(match, 'government-grant').filter(
            (event) => event.cityId === cityId,
        ),
        ({ movedFrom }) => movedFrom,
    );
}

/** The used infection cards that Resilient Population can take out of the match. */
export function cardsToTakeOut(match: Match): Option[] {
    return eventsNamed(match, 'resilient-population').flatMap(
        ({ cityId, place }) => (cityId === null ? [] : [{ id: cityId, place }]),
    );
}

/** The cities that can be pressed while a city is chosen for the event. */
export function eventCities(
    match: Match,
    event: 'airlift' | 'government-grant',
    pawn: number | null = null,
): string[] {
    return distinct(
        eventsNamed(match, event).flatMap((played) =>
            played.pawn === pawn && played.cityId !== null
                ? [played.cityId]
                : [],
        ),
    );
}

export type RowName = 'treat' | 'share' | 'role' | 'move' | 'build' | 'cure';

export type Row = {
    name: RowName;
    title: string;
    isUsable: boolean;
    /** What it does or costs, or why it cannot be used. */
    text: string | null;
};

/**
 * The list of actions in its order, on the person's own turn and else empty. `legalActions` alone decides what can be
 * used. The reasons are read from the position, and only explain.
 */
export function rows(table: Table): Row[] {
    const { match } = table;

    // To stop is possible exactly when an action is.
    if (placeOf(match, 'pass') === null) {
        return [];
    }

    const role = roleRow(table);

    return [
        treatRow(table),
        shareRow(table),
        ...(role === null ? [] : [role]),
        moveRow(table),
        buildRow(table),
        cureRow(table),
    ];
}

function treatRow({ match, map }: Table): Row {
    const { length } = treatments(match);

    return {
        name: 'treat',
        title: t('Treat a fever'),
        isUsable: length > 0,
        text:
            length > 0
                ? tc(':count fever in :city|:count fevers in :city', length, {
                      city: cardName(ownSeat(match).cityId, map),
                  })
                : t('No fever here'),
    };
}

function shareRow(table: Table): Row {
    const { gives, takes } = trades(table.match);
    const isUsable = gives.length > 0 || takes.length > 0;

    return {
        name: 'share',
        title: t('Share a card'),
        isUsable,
        text: isUsable ? tradeText(table) : noTradeText(table),
    };
}

function tradeText({ match, map }: Table): string {
    const { role, cityId } = ownSeat(match);
    const {
        gives,
        takes: [taken],
    } = trades(match);
    const city = cardName(cityId, map);

    if (gives.length > 0) {
        return role === 'researcher'
            ? t('Give any city card')
            : t('Give the :city card', { city });
    }

    const { name, role: giver } = match.seats[taken.seat];

    return giver === 'researcher'
        ? t("Ask for any of :name's cards", { name })
        : t('Take the :city card', { city });
}

function noTradeText({ match, map }: Table): string {
    const { cityId } = ownSeat(match);
    const here = match.seats.filter((seat) => seat.cityId === cityId);

    if (here.length === 1) {
        return t('Nobody else is here');
    }

    return here.some(({ role }) => role === 'researcher')
        ? t('No one here has a card to give')
        : t('No one here has the :city card', { city: cardName(cityId, map) });
}

/** Only three roles have an action of their own. */
function roleRow({ match, map }: Table): Row | null {
    const { role, cityId, cards, storedEvent } = ownSeat(match);

    switch (role) {
        case 'contingency-planner': {
            const { length } = eventsToFetch(match);

            return {
                name: 'role',
                title: t('Role: fetch an event'),
                isUsable: length > 0,
                text:
                    length > 0
                        ? t(':count among the used cards', { count: length })
                        : storedEvent !== null
                          ? t('Your card has one already')
                          : t('No event among the used cards'),
            };
        }
        case 'dispatcher':
            return {
                name: 'role',
                title: t('Role: move a pawn'),
                isUsable: pawnsToMove(match).some((pawn) => pawn !== null),
                text: null,
            };
        case 'operations-expert': {
            const isUsable = actionsOfKind(match, 'move').some(
                ({ way }) => way === 'station-flight',
            );

            return {
                name: 'role',
                title: t('Role: fly anywhere'),
                isUsable,
                text: isUsable
                    ? t('Any city card, once a turn')
                    : match.isStationFlightUsed
                      ? t('Used this turn')
                      : !match.stations.includes(cityId)
                        ? t('You need a station here')
                        : cityCards(cards, map).length === 0
                          ? t('You have no city card')
                          : null,
            };
        }
        default:
            return null;
    }
}

function moveRow({ match, map }: Table): Row {
    const ways = actionsOfKind(match, 'move').filter(
        ({ pawn }) => pawn === null,
    );

    return {
        name: 'move',
        title: t('Move'),
        isUsable: ways.length > 0,
        text: ways.some(({ way }) => way === 'charter-flight')
            ? t('Your :city card takes you anywhere', {
                  city: cardName(ownSeat(match).cityId, map),
              })
            : t('Press a city on the map'),
    };
}

function buildRow({ match, map }: Table): Row {
    const { role, cityId } = ownSeat(match);
    const city = cardName(cityId, map);
    const isUsable = buildHere(match) !== null;

    return {
        name: 'build',
        title: t('Build a station'),
        isUsable,
        text: isUsable
            ? role === 'operations-expert'
                ? t('No card needed')
                : t('Costs the :city card', { city })
            : match.stations.includes(cityId)
              ? t('There is one here already')
              : t('You need the :city card', { city }),
    };
}

function cureRow(table: Table): Row {
    const [cure] = cures(table.match);

    return {
        name: 'cure',
        title: t('Find a cure'),
        isUsable: cure !== undefined,
        text:
            cure === undefined
                ? noCureText(table)
                : t('You have :count :fever cards', {
                      count: cure.cards.length,
                      fever: feverName(cure.fever),
                  }),
    };
}

/** About the fever with the most cards, but a cured one only when no other can still be worked for. */
function noCureText({ match, map, rules }: Table): string {
    const { role, cards } = ownSeat(match);
    const needed =
        role === 'scientist' ? CARDS_FOR_CURE_OF_SCIENTIST : rules.cardsForCure;
    const colours = cityCards(cards, map).map(
        ({ region }) => match.fevers[region],
    );
    const held = distinct(colours)
        .map((fever) => ({
            fever,
            count: colours.filter((colour) => colour === fever).length,
            isCured: match.cured.includes(fever),
        }))
        .toSorted((a, b) => b.count - a.count);
    const [most] = held;

    if (most === undefined) {
        return t('You have no city card');
    }

    const open = held.find(({ isCured }) => !isCured);

    if (open !== undefined && open.count >= needed) {
        return t('You need a station here');
    }

    if (open === undefined || most.count >= needed) {
        return t(':fever is cured already', { fever: feverName(most.fever) });
    }

    return t('You have :count of :needed :fever cards', {
        count: open.count,
        needed,
        fever: feverName(open.fever),
    });
}

function cityCards(cards: string[], { cities }: Table['map']) {
    return cities.filter(({ id }) => cards.includes(id));
}

function ownSeat({ seats, seat }: Match): Seat {
    return seats[seat];
}

function eventsNamed(match: Match, event: EventCard): Listed<'play_event'>[] {
    return actionsOfKind(match, 'play_event').filter(
        (played) => played.event === event,
    );
}

function actionsOfKind<Kind extends LegalAction['kind']>(
    { legalActions }: Match,
    kind: Kind,
): Listed<Kind>[] {
    return legalActions.flatMap((action, place) =>
        action.kind === kind ? [{ ...action, place } as Listed<Kind>] : [],
    );
}

/** Actions that differ only in what is given up. Null when there is none. */
function decisionOf<Action extends { place: Place }>(
    actions: Action[],
    givenUp: (action: Action) => string | null,
): Decision | null {
    if (actions.length === 0) {
        return null;
    }

    const options = actions.flatMap((action) => {
        const id = givenUp(action);

        return id === null ? [] : [{ id, place: action.place }];
    });

    return options.length === 0
        ? { place: actions[0].place, options: null }
        : { place: null, options };
}

function distinct<T>(values: T[]): T[] {
    return [...new Set(values)];
}
