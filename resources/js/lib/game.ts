import type {
    Claim,
    GameData,
    GameEvent,
    GameMap,
    LegalAction,
    Phase,
    Route,
    RouteType,
    Rules,
    Station,
    Trip,
    VehicleType,
} from '@/types/game';

export const VEHICLE_TYPES: VehicleType[] = [
    '1',
    '2',
    '3',
    '4',
    '5',
    '8',
    'ferry',
    'bike',
    'taxi',
];

export const TYPE_NAMES: Record<VehicleType, string> = {
    '1': 'Line 1',
    '2': 'Line 2',
    '3': 'Line 3',
    '4': 'Line 4',
    '5': 'Line 5',
    '8': 'Line 8',
    ferry: 'Ferry',
    bike: 'Bike',
    taxi: 'Taxi',
};

const ORDINALS = ['', '1st', '2nd', '3rd', '4th', '5th'];

/** How long a press may still belong to the one before it, in milliseconds. */
const STRAY_PRESS_TIME = 400;

/** Free space around what is shown on the board, in pixels. Enough for a trip pin above its station. */
const FIT_MARGIN = 36;

export type Payment = Pick<Claim, 'type' | 'taxis'> & {
    /** The position in the list of legal actions. */
    action: number;
};

export type Point = { x: number; y: number };

export type Size = { width: number; height: number };

export type RouteStatus = 'open' | 'claimed' | 'own_parallel' | 'closed';

/** Whether a press comes so soon that it was meant for what the control was before. */
export function isStrayPress(now: number, before: number): boolean {
    return now - before < STRAY_PRESS_TIME;
}

export function signed(value: number): string {
    return value < 0 ? `−${-value}` : `${value}`;
}

export function plural(count: number, noun: string): string {
    return `${signed(count)} ${noun}${Math.abs(count) === 1 ? '' : 's'}`;
}

export function ordinal(placement: number): string {
    return ORDINALS[placement];
}

export function typeName(type: RouteType | null): string {
    return type === null ? 'Any type' : TYPE_NAMES[type];
}

export function routePoints(route: Route, rules: Rules): number {
    return rules.routePoints[route.length];
}

/** Whether the person can only watch in a room game. The phase is then about someone else. */
export function isWaiting({
    isRoom,
    results,
    legalActions,
}: GameData): boolean {
    return isRoom && results === null && legalActions.length === 0;
}

export function isChoosingTrips(phase: Phase): boolean {
    return phase === 'starting_trips' || phase === 'choose_trips';
}

/** Trips and the longest route count only when the game is over. */
export function scoreOf({ view, results }: GameData, seat: number): number {
    return results === null ? view.seats[seat].score : results[seat].score;
}

export function findStation(
    map: Pick<GameMap, 'stations'>,
    id: string,
): Station {
    return map.stations.find((station) => station.id === id)!;
}

export function findRoute(map: GameMap, id: string): Route {
    return map.routes.find((route) => route.id === id)!;
}

export function findTrip(map: GameMap, id: string): Trip {
    return map.trips.find((trip) => trip.id === id)!;
}

/** "{from} – {to}" for a route or a trip. */
export function endsLabel(
    { from, to }: Pick<Route, 'from' | 'to'>,
    map: Pick<GameMap, 'stations'>,
    separator = '–',
): string {
    return `${findStation(map, from).name} ${separator} ${findStation(map, to).name}`;
}

export function groupHand(
    cards: VehicleType[],
): { type: VehicleType; count: number }[] {
    return VEHICLE_TYPES.map((type) => ({
        type,
        count: cards.filter((card) => card === type).length,
    }));
}

/** Every way to pay for a route: fewest taxis first, then the type the person holds most of. */
export function paymentsFor(
    legalActions: LegalAction[],
    routeId: string,
    cards: VehicleType[],
): Payment[] {
    const held = (type: RouteType | null) =>
        cards.filter((card) => card === type).length;
    const position = (type: RouteType | null) =>
        type === null ? VEHICLE_TYPES.length : VEHICLE_TYPES.indexOf(type);

    return legalActions
        .flatMap((legal, action) =>
            legal.kind === 'claim_route' && legal.routeId === routeId
                ? [{ action, type: legal.type, taxis: legal.taxis }]
                : [],
        )
        .sort(
            (a, b) =>
                a.taxis - b.taxis ||
                held(b.type) - held(a.type) ||
                position(a.type) - position(b.type),
        );
}

/** The number of an action changes between versions, so a choice is known by what it pays. */
export function isSamePayment(a: Payment, b: Payment): boolean {
    return a.type === b.type && a.taxis === b.taxis;
}

export function paymentLabel(
    { type, taxis }: Pick<Payment, 'type' | 'taxis'>,
    length: number,
): string {
    if (type === null) {
        return plural(taxis, 'taxi');
    }

    const cards = `${length - taxis} × ${TYPE_NAMES[type]}`;

    return taxis === 0 ? cards : `${cards} + ${plural(taxis, 'taxi')}`;
}

/** The text for the log, or null for an event that is not listed. */
export function describeEvent(
    event: GameEvent,
    game: GameData,
    map: GameMap,
    rules: Rules,
): string | null {
    const name = (seat: number) => game.seats[seat].name;

    switch (event.type) {
        case 'game_started':
            return 'The game started.';
        case 'trips_kept':
            return `${name(event.data.seat)} kept ${plural(event.data.count, 'trip')}.`;
        case 'trips_offered':
            return `${name(event.data.seat)} drew trips.`;
        case 'face_up_card_drawn':
            return `${name(event.data.seat)} took ${TYPE_NAMES[event.data.type]}.`;
        case 'blind_card_drawn':
            return event.data.type === undefined
                ? `${name(event.data.seat)} drew from the deck.`
                : `${name(event.data.seat)} drew ${TYPE_NAMES[event.data.type]} from the deck.`;
        case 'route_claimed':
            return `${name(event.data.seat)} claimed ${endsLabel(findRoute(map, event.data.routeId), map)} for ${plural(event.data.points, 'point')}.`;
        case 'passed':
            return `${name(event.data.seat)} passed.`;
        case 'row_filled':
            return null;
        case 'row_replaced':
            return 'Three taxis were face up, so the row was replaced.';
        case 'deck_shuffled':
            return 'The used cards were shuffled into the deck.';
        case 'last_round_started':
            return `${name(event.data.seat)} ${event.data.seat === game.view.seat ? 'have' : 'has'} ${plural(rules.lastRoundCars - 1, 'car')} or fewer left. Everyone gets one last turn.`;
        case 'game_finished':
            return 'The game is over.';
    }
}

/** The event to show above the board: the latest claim by a bot, else its latest event, else any. */
export function recapEvent(
    events: GameEvent[],
    person: number,
): GameEvent | undefined {
    const listed = events.filter(({ type }) => type !== 'row_filled');
    const byBots = listed.filter(
        ({ data }) => 'seat' in data && data.seat !== person,
    );

    return (
        byBots.findLast(({ type }) => type === 'route_claimed') ??
        byBots.at(-1) ??
        listed.at(-1)
    );
}

export function drawnTypes(events: GameEvent[], person: number): VehicleType[] {
    return events.flatMap((event) =>
        (event.type === 'face_up_card_drawn' ||
            event.type === 'blind_card_drawn') &&
        event.data.seat === person &&
        event.data.type !== undefined
            ? [event.data.type]
            : [],
    );
}

/** The routes that others claimed since the person's last move. */
export function newRouteIds(game: GameData): string[] {
    return game.events.flatMap((event) =>
        event.type === 'route_claimed' && event.data.seat !== game.view.seat
            ? [event.data.routeId]
            : [],
    );
}

export function minimumTrips(legalActions: LegalAction[]): number {
    return Math.min(
        ...legalActions.flatMap((action) =>
            action.kind === 'keep_trips' ? [action.tripIds.length] : [],
        ),
    );
}

/** The position of the action that keeps exactly these trips, or -1. */
export function findKeepTripsAction(
    legalActions: LegalAction[],
    tripIds: string[],
): number {
    return legalActions.findIndex(
        (action) =>
            action.kind === 'keep_trips' &&
            action.tripIds.length === tripIds.length &&
            action.tripIds.every((id) => tripIds.includes(id)),
    );
}

export function canOnlyPass(legalActions: LegalAction[]): boolean {
    return legalActions[0]?.kind === 'pass';
}

export function statusOf(game: GameData): { title: string; line: string } {
    const { view, legalActions } = game;

    if (game.results !== null) {
        return { title: 'Game over', line: resultLine(game) };
    }

    if (isWaiting(game)) {
        return waitingStatus(game);
    }

    const status = phaseStatus(view.phase, legalActions);

    return view.turnsLeft === null
        ? status
        : { ...status, title: 'Your last turn' };
}

function waitingStatus({ view, seats }: GameData): {
    title: string;
    line: string;
} {
    if (view.phase === 'starting_trips') {
        const choosing = seats.filter((_, seat) => isChoosing(view, seat));

        return {
            title: 'Waiting for the others',
            line:
                choosing.length === 1
                    ? `${choosing[0].name} is choosing trips.`
                    : `${choosing.length} players are choosing trips.`,
        };
    }

    if (seats[view.seat].heldByBot) {
        return {
            title: 'A bot has your seat',
            line: 'Take it back to play from your next turn.',
        };
    }

    if (view.activeSeat === view.seat) {
        return {
            title: 'A bot is playing your turn',
            line: 'You play from your next turn.',
        };
    }

    return {
        title: `${seats[view.activeSeat!].name} is choosing`,
        line: turnsLine(view),
    };
}

/** Whether a seat has not chosen its starting trips yet. */
export function isChoosing(view: GameData['view'], seat: number): boolean {
    return view.seats[seat].tripCount === 0;
}

function turnsLine(view: GameData['view']): string {
    if (!hasTurnLeft(view)) {
        return 'You have no more turns.';
    }

    const turns = turnsUntilOwn(view);

    return turns === 1 ? 'You are next.' : `${turns} turns until yours.`;
}

/** Whether the person's turn is still to come while another is to act. Only the last round has an end. */
export function hasTurnLeft(view: GameData['view']): boolean {
    return view.turnsLeft === null || turnsUntilOwn(view) < view.turnsLeft;
}

function turnsUntilOwn({ turnOrder, activeSeat, seat }: GameData['view']) {
    return (
        (turnOrder.indexOf(seat) -
            turnOrder.indexOf(activeSeat!) +
            turnOrder.length) %
        turnOrder.length
    );
}

function phaseStatus(
    phase: Phase,
    legalActions: LegalAction[],
): { title: string; line: string } {
    if (isChoosingTrips(phase)) {
        return {
            title:
                phase === 'starting_trips'
                    ? 'Choose your trips'
                    : 'Choose trips to keep',
            line: `Keep at least ${minimumTrips(legalActions)}.`,
        };
    }

    if (phase === 'choose_second_card') {
        return {
            title: 'Draw one more card',
            line: 'Choose a card or draw from the deck.',
        };
    }

    if (canOnlyPass(legalActions)) {
        return { title: 'No moves left', line: 'You can only pass this turn.' };
    }

    const has = (...kinds: LegalAction['kind'][]) =>
        legalActions.some(({ kind }) => kinds.includes(kind));
    const options = [
        has('draw_face_up', 'draw_blind') && 'draw cards',
        has('claim_route') && 'claim a route',
        has('draw_trips') && 'draw trips',
    ].filter((option) => option !== false);
    const line = [options.slice(0, -1).join(', '), options.at(-1)]
        .filter(Boolean)
        .join(' or ');

    return {
        title: 'Your turn',
        line: `${line.charAt(0).toUpperCase()}${line.slice(1)}.`,
    };
}

function resultLine({ results, view }: GameData): string {
    const placements = results!.map(({ placement }) => placement);
    const own = placements[view.seat];
    const isShared = placements.filter((other) => other === own).length > 1;

    if (isShared) {
        return `You share ${own === 1 ? 'first' : ordinal(own)} place.`;
    }

    return own === 1 ? 'You won.' : `You came ${ordinal(own)}.`;
}

/** The seat that has claimed each route, by route ID. */
export function claimedRoutes({ view }: GameData): Map<string, number> {
    return new Map(
        view.seats.flatMap(({ claims }, seat) =>
            claims.map(({ routeId }) => [routeId, seat] as const),
        ),
    );
}

/** Whether a route that nobody has is closed for everyone, because its parallel route is taken. */
export function isClosedForAll(
    route: Route,
    owners: Map<string, number>,
    { view }: GameData,
    rules: Rules,
): boolean {
    return (
        !owners.has(route.id) &&
        route.parallel !== null &&
        owners.has(route.parallel) &&
        view.seats.length <= rules.closedParallelSeats
    );
}

/** The status for the person. Their own parallel route always closes the other one for them. */
export function routeStatus(
    route: Route,
    owners: Map<string, number>,
    game: GameData,
    rules: Rules,
): RouteStatus {
    if (owners.has(route.id)) {
        return 'claimed';
    }

    if (
        route.parallel !== null &&
        owners.get(route.parallel) === game.view.seat
    ) {
        return 'own_parallel';
    }

    return isClosedForAll(route, owners, game, rules) ? 'closed' : 'open';
}

/** Why the person cannot claim a route that has no payment among the legal actions. */
export function unavailableReason(
    route: Route,
    game: GameData,
    rules: Rules,
): string {
    const { view, seats } = game;
    const owners = claimedRoutes(game);
    const { carsLeft } = view.seats[view.seat];

    if (view.phase === 'finished') {
        return 'The game is over.';
    }

    switch (routeStatus(route, owners, game, rules)) {
        case 'claimed':
            return `Claimed by ${seats[owners.get(route.id)!].name}.`;
        case 'own_parallel':
            return 'You already have the parallel route.';
        case 'closed':
            return `Closed because ${seats[owners.get(route.parallel!)!].name} has the parallel route.`;
    }

    if (isWaiting(game)) {
        return carsLeft < route.length
            ? carsReason(route, carsLeft)
            : `Not your turn. ${cardsReason(route, view.cards)}`;
    }

    if (isChoosingTrips(view.phase)) {
        return 'Choose your trips first.';
    }

    if (view.phase === 'choose_second_card') {
        return 'Draw your second card first.';
    }

    return carsLeft < route.length
        ? carsReason(route, carsLeft)
        : cardsReason(route, view.cards);
}

function carsReason(route: Route, carsLeft: number): string {
    return `You need ${plural(route.length, 'car')} and have ${carsLeft} left.`;
}

function cardsReason(route: Route, cards: VehicleType[]): string {
    if (route.type === null) {
        return `You need ${plural(route.length, 'card')} of one type. Taxis can replace any of them.`;
    }

    const held = (type: VehicleType) =>
        cards.filter((card) => card === type).length;

    return `You need ${plural(route.length, `${TYPE_NAMES[route.type]} card`)}. You have ${held(route.type)}, plus ${plural(held('taxi'), 'taxi')}.`;
}

/** Claimable routes first, then by points with the highest first, then by name. */
export function listRoutes(
    routes: Route[],
    claimable: Set<string>,
    map: GameMap,
): Route[] {
    return routes.toSorted(
        (a, b) =>
            Number(claimable.has(b.id)) - Number(claimable.has(a.id)) ||
            b.length - a.length ||
            endsLabel(a, map).localeCompare(endsLabel(b, map), 'sv') ||
            a.id.localeCompare(b.id),
    );
}

/** -1 for the left one of two parallel routes, 1 for the right one, 0 for a single route. */
export function parallelSide(route: Route): -1 | 0 | 1 {
    if (route.parallel === null) {
        return 0;
    }

    return route.id.endsWith('-a') ? -1 : 1;
}

/** Where a route starts on the board, its angle in degrees and its length from station to station. */
export function routeLine(
    route: Route,
    map: Pick<GameMap, 'stations'>,
    parallelShift: number,
): Point & { angle: number; length: number } {
    const from = findStation(map, route.from);
    const to = findStation(map, route.to);
    const length = Math.hypot(to.x - from.x, to.y - from.y);
    const shift = (parallelSide(route) * parallelShift) / length;

    return {
        x: from.x - (to.y - from.y) * shift,
        y: from.y + (to.x - from.x) * shift,
        angle: (Math.atan2(to.y - from.y, to.x - from.x) * 180) / Math.PI,
        length,
    };
}

export function routesNear(
    point: Point,
    distance: number,
    map: GameMap,
    parallelShift: number,
): Route[] {
    return map.routes.filter((route) => {
        const line = routeLine(route, map, parallelShift);
        const angle = (line.angle * Math.PI) / 180;
        const dx = point.x - line.x;
        const dy = point.y - line.y;
        const along = dx * Math.cos(angle) + dy * Math.sin(angle);
        const across = dy * Math.cos(angle) - dx * Math.sin(angle);
        const beyond = along - Math.min(Math.max(along, 0), line.length);

        return Math.hypot(beyond, across) <= distance;
    });
}

export function middleOf(points: Point[]): Point {
    const xs = points.map(({ x }) => x);
    const ys = points.map(({ y }) => y);

    return {
        x: (Math.min(...xs) + Math.max(...xs)) / 2,
        y: (Math.min(...ys) + Math.max(...ys)) / 2,
    };
}

/** The scale that shows all the points: the current one if they fit, else the largest that does, but never below the whole map. */
export function fitScale(
    points: Point[],
    scale: number,
    wholeScale: number,
    size: Size,
): number {
    const middle = middleOf(points);
    const span = (axis: 'x' | 'y') =>
        2 * Math.max(...points.map((point) => point[axis] - middle[axis]));

    return Math.max(
        wholeScale,
        Math.min(
            scale,
            (size.width - 2 * FIT_MARGIN) / span('x'),
            (size.height - 2 * FIT_MARGIN) / span('y'),
        ),
    );
}
