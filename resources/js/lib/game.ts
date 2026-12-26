import type {
    Claim,
    GameData,
    GameEvent,
    GameMap,
    LegalAction,
    MarkedTrip,
    Phase,
    Route,
    RouteType,
    Rules,
    Station,
    Trip,
    VehicleType,
} from '@/types/game';
import { isRoundBadge } from '@/components/game/badges';
import { currentLocale, t, tc } from './i18n';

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

/** How long a press may still belong to the one before it, in milliseconds. */
const STRAY_PRESS_TIME = 400;

/** Free space around what is shown on the board, in pixels. Enough for a trip pin above its station. */
const FIT_MARGIN = 36;

/** How far the white ring of a station reaches, in board units like the two spaces below. */
export const STATION_RADIUS = 13.5;

/** The space that a route leaves free at each station. */
export const STATION_GAP = 19;

/** The space between two steps of a route. */
export const CAR_GAP = 4;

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

export function ordinal(placement: number): string {
    return tc('{1} 1st|{2} 2nd|{3} 3rd|{4} 4th|{5} 5th', placement);
}

export function typeName(type: VehicleType | null): string {
    switch (type) {
        case null:
            return t('Any type');
        case 'ferry':
            return t('Ferry');
        case 'bike':
            return t('Bike');
        case 'taxi':
            return t('Taxi');
        default:
            return t('Line :number', { number: type });
    }
}

/** The name of a card type inside a sentence: Swedish writes it in lower case. */
export function typeNameInSentence(type: VehicleType | null): string {
    const name = typeName(type);

    return currentLocale() === 'sv' ? name.toLocaleLowerCase('sv') : name;
}

export function routePoints(route: Route, rules: Rules): number {
    return rules.routePoints[route.length];
}

/** The type, the cars and the points of a route on one line. */
export function routeFacts(route: Route, rules: Rules): string {
    return `${typeName(route.type)} · ${tc(':count car|:count cars', route.length)} · ${tc(':count point|:count points', routePoints(route, rules))}`;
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

export type HeldTrip = { trip: Trip; letter: string; isCompleted: boolean };

/** The letter of a trip by its place: A to Z, and then A1, B1 and so on. */
export function tripLetter(place: number): string {
    const letter = String.fromCharCode(65 + (place % 26));

    return place < 26 ? letter : `${letter}${Math.floor(place / 26)}`;
}

/** Your trips in the order you got them. The server only adds trips at the end, so a letter never changes. */
export function heldTrips(
    { view, completedTripIds }: GameData,
    map: GameMap,
): HeldTrip[] {
    return view.trips.map((id, place) => ({
        trip: findTrip(map, id),
        letter: tripLetter(place),
        isCompleted: completedTripIds.includes(id),
    }));
}

/** The trips with pins on the board: those not completed until the game is over, the offered ones, and the one you show. */
export function markedTrips(
    game: GameData,
    map: GameMap,
    selectedIds: string[],
    shownId: string | null,
): MarkedTrip[] {
    const { trips, offeredTrips } = game.view;

    return [
        ...heldTrips(game, map)
            .filter(
                ({ trip, isCompleted }) =>
                    trip.id === shownId ||
                    (!isCompleted && game.results === null),
            )
            .map(({ trip, letter }) => ({
                trip,
                letter,
                hasLine: trip.id === shownId,
            })),
        ...offeredTrips.map((id, index) => ({
            trip: findTrip(map, id),
            letter: tripLetter(trips.length + index),
            hasLine: selectedIds.includes(id),
        })),
    ];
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
    const taxiCount = tc(':count taxi|:count taxis', taxis);

    if (type === null) {
        return taxiCount;
    }

    const cards = `${length - taxis} × ${typeNameInSentence(type)}`;

    return taxis === 0 ? cards : `${cards} + ${taxiCount}`;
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
            return t('The game started.');
        case 'trips_kept':
            return tc(
                ':name kept :count trip.|:name kept :count trips.',
                event.data.count,
                {
                    name: name(event.data.seat),
                },
            );
        case 'trips_offered':
            return t(':name drew trips.', { name: name(event.data.seat) });
        case 'face_up_card_drawn':
            return t(':name took :type.', {
                name: name(event.data.seat),
                type: typeNameInSentence(event.data.type),
            });
        case 'blind_card_drawn':
            return event.data.type === undefined
                ? t(':name drew from the deck.', {
                      name: name(event.data.seat),
                  })
                : t(':name drew :type from the deck.', {
                      name: name(event.data.seat),
                      type: typeNameInSentence(event.data.type),
                  });
        case 'route_claimed':
            return tc(
                ':name claimed :route for :count point.|:name claimed :route for :count points.',
                event.data.points,
                {
                    name: name(event.data.seat),
                    route: endsLabel(findRoute(map, event.data.routeId), map),
                },
            );
        case 'passed':
            return t(':name passed.', { name: name(event.data.seat) });
        case 'row_filled':
            return null;
        case 'row_replaced':
            return t('Three taxis were face up, so the row was replaced.');
        case 'deck_shuffled':
            return t('The used cards were shuffled into the deck.');
        case 'last_round_started':
            return event.data.seat === game.view.seat
                ? tc(
                      'You have :count car or fewer left. Everyone gets one last turn.|You have :count cars or fewer left. Everyone gets one last turn.',
                      rules.lastRoundCars - 1,
                  )
                : tc(
                      ':name has :count car or fewer left. Everyone gets one last turn.|:name has :count cars or fewer left. Everyone gets one last turn.',
                      rules.lastRoundCars - 1,
                      { name: name(event.data.seat) },
                  );
        case 'game_finished':
            return t('The game is over.');
    }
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
        return { title: t('Game over'), line: resultLine(game) };
    }

    if (isWaiting(game)) {
        return waitingStatus(game);
    }

    const status = phaseStatus(view.phase, legalActions);

    return view.turnsLeft === null
        ? status
        : { ...status, title: t('Your last turn') };
}

function waitingStatus({ view, seats }: GameData): {
    title: string;
    line: string;
} {
    if (view.phase === 'starting_trips') {
        const choosing = seats.filter((_, seat) => isChoosing(view, seat));

        return {
            title: t('Waiting for the others'),
            line:
                choosing.length === 1
                    ? t(':name is choosing trips.', { name: choosing[0].name })
                    : t(':count players are choosing trips.', {
                          count: choosing.length,
                      }),
        };
    }

    if (seats[view.seat].heldByBot) {
        return {
            title: t('A bot has your seat'),
            line: t('Take it back for your next turn.'),
        };
    }

    if (view.activeSeat === view.seat) {
        return {
            title: t('A bot is playing your turn'),
            line: t('You play from your next turn.'),
        };
    }

    return {
        title: t(':name is choosing', { name: seats[view.activeSeat!].name }),
        line: turnsLine(view),
    };
}

/** Whether a seat has not chosen its starting trips yet. */
export function isChoosing(view: GameData['view'], seat: number): boolean {
    return view.seats[seat].tripCount === 0;
}

function turnsLine(view: GameData['view']): string {
    if (!hasTurnLeft(view)) {
        return t('You have no more turns.');
    }

    const turns = turnsUntilOwn(view);

    return turns === 1
        ? t('You are next.')
        : t(':count turns until yours.', { count: turns });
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
                    ? t('Choose your trips')
                    : t('Choose trips to keep'),
            line: t('Keep at least :count.', {
                count: minimumTrips(legalActions),
            }),
        };
    }

    if (phase === 'choose_second_card') {
        return {
            title: t('Draw one more card'),
            line: t('Choose a card or draw from the deck.'),
        };
    }

    if (canOnlyPass(legalActions)) {
        return {
            title: t('No moves left'),
            line: t('You can only pass this turn.'),
        };
    }

    const has = (...kinds: LegalAction['kind'][]) =>
        legalActions.some(({ kind }) => kinds.includes(kind));
    return {
        title: t('Your turn'),
        line: optionsLine(
            has('draw_face_up', 'draw_blind'),
            has('claim_route'),
            has('draw_trips'),
        ),
    };
}

/** Whole sentences, since the languages join the options differently. */
function optionsLine(
    canDraw: boolean,
    canClaim: boolean,
    canDrawTrips: boolean,
): string {
    if (canDraw && canClaim && canDrawTrips) {
        return t('Draw cards, claim a route or draw trips.');
    }

    if (canDraw) {
        return canClaim
            ? t('Draw cards or claim a route.')
            : canDrawTrips
              ? t('Draw cards or draw trips.')
              : t('Draw cards.');
    }

    if (canClaim) {
        return canDrawTrips
            ? t('Claim a route or draw trips.')
            : t('Claim a route.');
    }

    return canDrawTrips ? t('Draw trips.') : '';
}

function resultLine({ results, view }: GameData): string {
    const placements = results!.map(({ placement }) => placement);
    const own = placements[view.seat];
    const isShared = placements.filter((other) => other === own).length > 1;

    return isShared
        ? tc(
              '{1} You share first place.|{2} You share 2nd place.|{3} You share 3rd place.|{4} You share 4th place.',
              own,
          )
        : tc(
              '{1} You won.|{2} You came 2nd.|{3} You came 3rd.|{4} You came 4th.|{5} You came 5th.',
              own,
          );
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

/** Who has the route, or why nobody or not the person can take it any more. Null while it is open. */
export function takenReason(
    route: Route,
    game: GameData,
    rules: Rules,
): string | null {
    const { view, seats } = game;
    const owners = claimedRoutes(game);

    switch (routeStatus(route, owners, game, rules)) {
        case 'claimed':
            return owners.get(route.id) === view.seat
                ? t('You claimed this route.')
                : t('Claimed by :name.', {
                      name: seats[owners.get(route.id)!].name,
                  });
        case 'own_parallel':
            return t('You already have the parallel route.');
        case 'closed':
            return t('Closed because :name has the parallel route.', {
                name: seats[owners.get(route.parallel!)!].name,
            });
        case 'open':
            return null;
    }
}

/** Why the person cannot claim a route that has no payment among the legal actions. */
export function unavailableReason(
    route: Route,
    game: GameData,
    rules: Rules,
): string {
    const { view } = game;
    const { carsLeft } = view.seats[view.seat];

    if (view.phase === 'finished') {
        return t('The game is over.');
    }

    const taken = takenReason(route, game, rules);

    if (taken !== null) {
        return taken;
    }

    if (isWaiting(game)) {
        return carsLeft < route.length
            ? carsReason(route, carsLeft)
            : t('Not your turn. :reason', {
                  reason: cardsReason(route, view.cards),
              });
    }

    if (isChoosingTrips(view.phase)) {
        return t('Choose your trips first.');
    }

    if (view.phase === 'choose_second_card') {
        return t('Draw your second card first.');
    }

    return carsLeft < route.length
        ? carsReason(route, carsLeft)
        : cardsReason(route, view.cards);
}

function carsReason(route: Route, carsLeft: number): string {
    return tc(
        'You need :count car and have :left left.|You need :count cars and have :left left.',
        route.length,
        { left: carsLeft },
    );
}

function cardsReason(route: Route, cards: VehicleType[]): string {
    if (route.type === null) {
        return tc(
            'You need :count card of one type. Taxis can replace any of them.|You need :count cards of one type. Taxis can replace any of them.',
            route.length,
        );
    }

    const held = (type: VehicleType) =>
        cards.filter((card) => card === type).length;

    return [
        tc(
            'You need :count :type card.|You need :count :type cards.',
            route.length,
            { type: typeNameInSentence(route.type) },
        ),
        tc(
            'You have :held, plus :count taxi.|You have :held, plus :count taxis.',
            held('taxi'),
            { held: held(route.type) },
        ),
    ].join(' ');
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

/** A way on the screen, as the way inside the turned group of a route with this angle. */
export function turnedBack({ x, y }: Point, angle: number): Point {
    const radians = (angle * Math.PI) / 180;

    return {
        x: x * Math.cos(radians) + y * Math.sin(radians),
        y: y * Math.cos(radians) - x * Math.sin(radians),
    };
}

/** Badges that make room for a name or another badge, as a share of the route. The others stand in the middle, or at a third on parallel routes. */
const BADGE_PLACES: Record<string, number> = {
    'lundbystrand-stenpiren': 0.42,
    'stenpiren-jarntorget': 0.58,
};

/** The middle of the sign or the marker of a route. */
export function badgePlace(
    {
        route,
        map,
        parallelShift,
    }: { route: Route; map: GameMap; parallelShift: number },
    isOverview: boolean,
): Point {
    const line = routeLine(route, map, parallelShift);
    const side = parallelSide(route);
    const place = side === 0 ? 1 / 2 : side < 0 ? 1 / 3 : 2 / 3;
    const angle = (line.angle * Math.PI) / 180;
    // The overview has no names to make room for, and no signs.
    const along = isOverview
        ? line.length * place
        : besideStepEnds(
              route,
              angle,
              line.length,
              line.length * (BADGE_PLACES[route.id] ?? place),
          );

    return {
        x: line.x + along * Math.cos(angle),
        y: line.y + along * Math.sin(angle),
    };
}

/** Half the width of a sign, and how round the corners of a square one are, as TypeBadge draws them on the board. */
const SIGN_RADIUS = 11;
const SIGN_CORNER = 6;

/**
 * The place nearest to this one along a route where a sign leaves both ends of a step visible, so that the steps can be
 * counted. Where the steps are too short for that it is the middle of the space between two of them.
 */
function besideStepEnds(
    route: Route,
    angle: number,
    length: number,
    wished: number,
): number {
    // How far the sign reaches along the route. A square one is wider from corner to corner.
    const reach = isRoundBadge(route.type)
        ? SIGN_RADIUS
        : SIGN_CORNER +
          (SIGN_RADIUS - SIGN_CORNER) *
              (Math.abs(Math.cos(angle)) + Math.abs(Math.sin(angle)));
    // One unit of the step must show beside it.
    const room = reach + 1;
    const pitch = (length - 2 * STATION_GAP + CAR_GAP) / route.length;
    const fromFirst = wished - STATION_GAP;
    const steps = (fromFirst + CAR_GAP / 2) / pitch;

    if (pitch - CAR_GAP < 2 * room) {
        return STATION_GAP + Math.round(steps) * pitch - CAR_GAP / 2;
    }

    const start = Math.floor(steps) * pitch;

    return (
        STATION_GAP +
        Math.min(
            Math.max(fromFirst, start + room),
            start + pitch - CAR_GAP - room,
        )
    );
}

/** The order to draw in: the longest first, so that a shorter one lies on top. A short route loses more when one of its steps is hidden. */
export function routesToDraw(map: GameMap): Route[] {
    const lengthOf = (route: Route) => routeLine(route, map, 0).length;

    return map.routes.toSorted((a, b) => lengthOf(b) - lengthOf(a));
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
