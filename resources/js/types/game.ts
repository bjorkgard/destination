import type { Flight } from '@/lib/city/flight';

export type RouteType = '1' | '2' | '3' | '4' | '5' | '8' | 'ferry' | 'bike';

export type VehicleType = RouteType | 'taxi';

export type BotLevel = 'easy' | 'normal' | 'hard';

export type Phase =
    | 'starting_trips'
    | 'choose_action'
    | 'choose_second_card'
    | 'choose_trips'
    | 'finished';

export type Station = {
    id: string;
    name: string;
    x: number;
    y: number;
};

export type Route = {
    id: string;
    from: string;
    to: string;
    length: number;
    /** Null when any one type can pay. */
    type: RouteType | null;
    /** The other route between the same stations. */
    parallel: string | null;
};

export type Trip = {
    id: string;
    from: string;
    to: string;
    points: number;
};

/** A trip as the board marks it. */
export type MarkedTrip = {
    trip: Trip;
    letter: string;
    hasLine: boolean;
};

export type GameMap = {
    stations: Station[];
    routes: Route[];
    trips: Trip[];
};

/** The numbers from the rules that the page shows or needs. */
export type Rules = {
    /** Points by route length. */
    routePoints: Record<number, number>;
    /** Up to this many seats, claiming one parallel route closes the other. */
    closedParallelSeats: number;
    longestRouteBonus: number;
    /** Ending a turn with fewer cars than this starts the last round. */
    lastRoundCars: number;
};

export type Claim = {
    routeId: string;
    /** Null when taxis alone paid. */
    type: RouteType | null;
    taxis: number;
};

export type LegalAction =
    | { kind: 'keep_trips'; tripIds: string[] }
    | { kind: 'draw_face_up'; index: number }
    | { kind: 'draw_blind' }
    | ({ kind: 'claim_route' } & Claim)
    | { kind: 'draw_trips' }
    | { kind: 'pass' };

/** Events without data arrive with an empty list. */
export type GameEvent = { sequence: number } & (
    | { type: 'game_started'; data: { turnOrder: number[] } }
    | { type: 'trips_kept'; data: { seat: number; count: number } }
    | { type: 'trips_offered'; data: { seat: number; count: number } }
    | { type: 'face_up_card_drawn'; data: { seat: number; type: VehicleType } }
    | { type: 'blind_card_drawn'; data: { seat: number; type?: VehicleType } }
    | {
          type: 'route_claimed';
          data: { seat: number; points: number } & Claim;
      }
    | { type: 'passed'; data: { seat: number } }
    | { type: 'row_filled'; data: { faceUp: VehicleType[] } }
    | { type: 'row_replaced'; data: { faceUp: VehicleType[] } }
    | { type: 'deck_shuffled'; data: { count: number } }
    | { type: 'last_round_started'; data: { seat: number } }
    | { type: 'game_finished'; data: never[] }
);

export type SeatResult = {
    seat: number;
    score: number;
    placement: number;
    completedTripIds: string[];
    missedTripIds: string[];
    longestRoute: { length: number };
};

export type GameData = {
    id: string;
    /** Where the server tells of a new version. Null in the guide, which nobody else changes. */
    channel: string | null;
    /** Whether people meet in the game. It then has time limits. */
    isRoom: boolean;
    version: number;
    status: 'playing' | 'finished';
    /** When the turn ends at the latest. Null when a bot is to act or there is no limit. */
    deadline: string | null;
    /** The clock that the deadline belongs to. */
    serverTime: string;
    /** Own turns in a row whose time ran out. */
    missedTurns: number;
    /** Whether the seat belongs to the logged-in account, not to a guest. */
    isAccountSeat: boolean;
    view: {
        seat: number;
        phase: Phase;
        /** Null while starting trips are chosen and after the end. */
        activeSeat: number | null;
        turnOrder: number[];
        turnsLeft: number | null;
        faceUp: VehicleType[];
        deckCount: number;
        discardCount: number;
        tripDeckCount: number;
        cards: VehicleType[];
        trips: string[];
        offeredTrips: string[];
        seats: {
            carsLeft: number;
            score: number;
            cardCount: number;
            tripCount: number;
            claims: Claim[];
        }[];
    };
    seats: {
        name: string;
        /** Null for a guest, a bot and an avatar that the viewer may not see. */
        avatar: string | null;
        /** Null for a person, also while a bot holds their seat. */
        botLevel: BotLevel | null;
        heldByBot: boolean;
        left: boolean;
    }[];
    legalActions: LegalAction[];
    completedTripIds: string[];
    events: GameEvent[];
    results: SeatResult[] | null;
    /** The seat's longest route after the end. Null before it, and without a route. */
    flight: Flight | null;
    /** The seat's flight link. Only a player's seat can have one. */
    flightToken: string | null;
};
