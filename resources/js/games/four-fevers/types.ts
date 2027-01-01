import type { BotLevel } from '@/types/game';
import type { RoomData } from '@/types/room';

/** In the order that they always stand in. */
export const FEVERS = ['ember', 'glass', 'moss', 'static'] as const;

export type Fever = (typeof FEVERS)[number];

export type Region =
    | 'americas'
    | 'europe'
    | 'africa-and-the-gulf'
    | 'asia-and-the-pacific';

export type Role =
    | 'contingency-planner'
    | 'dispatcher'
    | 'medic'
    | 'operations-expert'
    | 'quarantine-specialist'
    | 'researcher'
    | 'scientist';

export type EventCard =
    | 'airlift'
    | 'forecast'
    | 'government-grant'
    | 'one-quiet-night'
    | 'resilient-population';

export type MoveWay =
    | 'drive-or-ferry'
    | 'direct-flight'
    | 'charter-flight'
    | 'shuttle-flight'
    | 'to-pawn'
    | 'station-flight';

export type Difficulty = 'introductory' | 'standard' | 'heroic';

/** A level to choose, as the server lists them. */
export type DifficultyOption = { value: Difficulty; epidemicCards: number };

/** A room that has not started. */
export type Room = RoomData & { difficulty: Difficulty };

export type Phase =
    | 'actions'
    | 'draw'
    | 'intensify'
    | 'second-epidemic'
    | 'spread'
    | 'infection-card';

export type Loss = 'outbreaks' | 'pieces' | 'player-cards';

type PlayedEvent = {
    event: EventCard;
    /** The seat of the pawn that Airlift moves. Null is the own pawn. */
    pawn: number | null;
    /** Where the pawn or the station goes, or the infection card that is taken out. */
    cityId: string | null;
    /** The city that gives up its station. Null unless all of them are on the board. */
    movedFrom: string | null;
};

type SharedCard = { card: string; giver: number; receiver: number };

/** One thing that the person can do. Its place in the list is what the page sends. */
export type LegalAction =
    | {
          kind: 'move';
          way: MoveWay;
          cityId: string;
          /** The seat of the pawn. Null is the own pawn. */
          pawn: number | null;
          /** The card that was chosen to pay with. Only a station flight has one. */
          card: string | null;
          /** The city card that it takes, whatever the way. */
          cost: string | null;
      }
    | { kind: 'build_station'; movedFrom: string | null }
    | { kind: 'treat'; fever: Fever }
    | ({ kind: 'share_knowledge' } & SharedCard)
    | { kind: 'find_cure'; fever: Fever; cards: string[] }
    | { kind: 'fetch_event'; event: EventCard }
    | ({ kind: 'play_event' } & PlayedEvent)
    | { kind: 'answer'; isYes: boolean }
    | { kind: 'order_forecast' }
    | { kind: 'discard'; card: string }
    | { kind: 'pass' }
    | { kind: 'go_on' }
    | { kind: 'take_back' };

/** What each type of event tells. A card is a city ID, an event or "epidemic". */
export type EventData = {
    game_started: {
        roles: Role[];
        hands: string[][];
        fevers: Record<Region, Fever>;
        infected: { cityId: string; pieces: number }[];
        startingSeat: number;
    };
    pawn_moved: Trip;
    pawn_moved_by_other: Trip & { movedBy: number };
    station_built: {
        seat: number;
        cityId: string;
        movedFrom: string | null;
        card: string | null;
    };
    /** `pieces` is how many were taken away. */
    fever_treated: {
        seat: number;
        cityId: string;
        fever: Fever;
        pieces: number;
    };
    medic_cleared: {
        seat: number;
        cityId: string;
        fever: Fever;
        pieces: number;
    };
    share_asked: { seat: number; askedSeat: number } & SharedCard;
    share_refused: { seat: number };
    card_shared: SharedCard;
    move_asked: {
        seat: number;
        askedSeat: number;
        kind: MoveWay | 'airlift';
        cityId: string;
        card: string | null;
    };
    move_refused: { seat: number };
    cure_found: { seat: number; fever: Fever; cards: string[] };
    fever_eradicated: { fever: Fever };
    event_stored: { seat: number; event: EventCard };
    event_played: { seat: number; event: EventCard; leftMatch: boolean };
    forecast_shown: { seat: number; cards: string[] };
    forecast_ordered: { seat: number; cards: string[] };
    infection_card_removed: { seat: number; cityId: string };
    passed: { seat: number; actionsLeft: number };
    action_taken_back: { seat: number };
    cards_drawn: { seat: number; cards: string[] };
    card_discarded: { seat: number; card: string };
    rate_increased: { step: number; rate: number };
    infection_shuffled: { cards: number };
    spread_started: { cards: number };
    spread_skipped: { quietNights: number };
    /** `pieces` is how many were placed. */
    city_infected: {
        cityId: string;
        fever: Fever;
        pieces: number;
        epidemic: boolean;
        isProtected: boolean;
    };
    /** The cities in `waiting` are full, and break out after this one. */
    outbreak: {
        cityId: string;
        fever: Fever;
        number: number;
        infected: string[];
        waiting: string[];
        protected: string[];
    };
    turn_started: { seat: number };
    match_won: { seat: number; fever: Fever };
    match_lost:
        | { reason: 'outbreaks'; cityId: string }
        | { reason: 'pieces'; cityId: string; fever: Fever; missing: number }
        | { reason: 'player-cards'; seat: number; cardsLeft: number };
};

type Trip = {
    /** Whose pawn it is. */
    seat: number;
    from: string;
    to: string;
    kind: MoveWay | 'airlift';
    link: LinkKind | null;
    card: string | null;
};

export type EventType = keyof EventData;

/** Why a bot did it. A newer server can send another kind. */
export type Why =
    /** Without a city it is about all of the map. */
    | { kind: 'danger'; cityId?: string }
    | { kind: 'cure'; fever: Fever }
    | { kind: 'spare' | 'event' | 'nothing-better' };

export type MatchEvent = {
    [Type in EventType]: {
        sequence: number;
        type: Type;
        /** Only the first event of what a bot did can have `why`. */
        data: EventData[Type] & { why?: Why };
    };
}[EventType];

export type Question = { seat: number; askedSeat: number } & (
    | { type: 'share'; action: SharedCard }
    | {
          type: 'move';
          action: {
              kind: MoveWay;
              cityId: string;
              pawn: number;
              card: string | null;
          };
      }
    | { type: 'event'; action: PlayedEvent }
);

export type Seat = {
    /** "You" for the own seat, in the language of the page. */
    name: string;
    avatar: string | null;
    botLevel: BotLevel | null;
    role: Role;
    cityId: string;
    /** City IDs and events. */
    cards: string[];
    /** The event on the role card. It is not in `cards`. */
    storedEvent: EventCard | null;
    /** Whether a bot keeps the seat of a person. Only in a room. */
    heldByBot?: boolean;
};

/** Whom a room waits for, and until when. */
export type Clock = {
    /** Null when the match is over, and at a pause, which is for everyone in `holders`. */
    seat: number | null;
    /** `event` is someone who has pressed "Wait", and `pause` anyone who can press it in the turn of a bot. */
    kind:
        | 'answer'
        | 'forecast'
        | 'discard'
        | 'event'
        | 'turn'
        | 'pause'
        | 'bot'
        | 'nobody';
    /** By the clock of the server. Null while a bot is to act and when the match is over. */
    endsAt: string | null;
};

/** What only a match in a room has. */
export type RoomFields = {
    channel: string;
    serverTime: string;
    clock: Clock | null;
    /** The people who can play an event in the turn of another now, also those who said "Do not play". */
    holders: number[];
    /** Whether the person can press "Wait". */
    canWait: boolean;
    /** The order of a Forecast while it is laid. Null until the first card is moved. */
    forecastDraft: string[] | null;
    /** How many turns in a row the person has missed. */
    missedTurns: number;
    /** The version that the person made their own last move in. 0 before the first. */
    actedVersion: number;
    /** Whether the person has said "Do not play" since the position last changed. */
    hasPassed: boolean;
    /** The seat of a person whose turn a bot finishes. */
    botTurn: number | null;
};

/** The match as the server sends it, with the page and after every move. */
export type Match = {
    id: string;
    version: number;
    status: 'playing' | 'finished';
    difficulty: Difficulty;
    /** The own place in `seats`. */
    seat: number;
    seats: Seat[];
    activeSeat: number;
    /** Who the match waits for: the one asked, with a Forecast or over the hand limit, and else the one whose turn it is. */
    seatToAct: number;
    phase: Phase;
    actionsLeft: number;
    /** How many have begun, the first one included. */
    turns: number;
    /** By city, without the cities and the fevers that have none. */
    pieces: Record<string, Partial<Record<Fever, number>>>;
    fevers: Record<Region, Fever>;
    cured: Fever[];
    /** The cities with a research station. */
    stations: string[];
    outbreaks: number;
    /** The place on the track of the infection rate. The first is 1. */
    infectionStep: number;
    infectionRate: number;
    infectionCardsLeft: number;
    /** Epidemic cards of this draw that still wait. */
    epidemicsLeft: number;
    isStationFlightUsed: boolean;
    /** The newest card is last, as in `infectionDiscard`. */
    playerDiscard: string[];
    infectionDiscard: string[];
    playerDeckCount: number;
    infectionDeckCount: number;
    quietNights: number;
    question: Question | null;
    /** The cards that a Forecast shows, the first turned first. Null when none waits for its order. */
    forecast: string[] | null;
    /** Null unless the team lost. */
    loss: Loss | null;
    legalActions: LegalAction[];
    /** The events of this turn that used an action, for whoever has the turn, without those that were taken back. */
    taken: MatchEvent[];
    events: MatchEvent[];
} & Partial<RoomFields>;

/** The side of the city where its name stands, and how far it is pushed along that side. */
export type Label = {
    side: 'n' | 'e' | 's' | 'w';
    push: number;
};

export type City = {
    id: string;
    /** In English. `cityName()` has the name to show. */
    name: string;
    region: Region;
    x: number;
    y: number;
    label: Label;
};

export type LinkKind = 'land' | 'sea';

export type Link = {
    from: string;
    to: string;
    kind: LinkKind;
    /** The control point of a curved line. */
    curve: [number, number] | null;
    /** Where the line leaves the map, for `from` and then `to`. */
    edges: [[number, number], [number, number]] | null;
};

/** Left, top, right and bottom from the point where an object stands, in board units. */
export type Sides = [number, number, number, number];

/** A part of the sheet: its left, top, width and height in pixels, and what it covers of the board. */
export type SheetCell = {
    cell: [number, number, number, number];
    covers: Sides;
};

/** The 3D objects as objects.py packs them, for one that is as large as when it stands alone in a city. */
export type ObjectSheet = {
    width: number;
    height: number;
    objects: Record<
        string,
        SheetCell & {
            /** The object itself. */
            body: Sides;
            shadow: SheetCell;
        }
    >;
};

export type WorldMap = {
    cities: City[];
    links: Link[];
    /** The coasts of each region, as an SVG path in board units. */
    land: Record<Region, string>;
    /** The addresses of the picture of the board: 1350 and 2700 pixels wide. */
    pictures: Record<'avif' | 'webp', { small: string; large: string }>;
    /** What the 3D objects are cut out of, and its addresses. */
    sheet: ObjectSheet & { pictures: Record<'avif' | 'webp', string> };
    /** The addresses of the sheet of drawings on the cards. card-picture.tsx has what lies where. */
    cards: Record<'avif' | 'webp', string>;
};

/** The rules in numbers, and how many Epidemic cards the match has. */
export type Rules = {
    cures: number;
    outbreaks: number;
    actions: number;
    cardsPerDraw: number;
    handLimit: number;
    piecesPerFever: number;
    piecesPerCity: number;
    stations: number;
    cardsForCure: number;
    /** By step on the track. The first is step 1. */
    infectionRates: number[];
    epidemicCards: number;
};

/** All that the page gets. The map and the rules never change. */
export type Table = { match: Match; map: WorldMap; rules: Rules };
