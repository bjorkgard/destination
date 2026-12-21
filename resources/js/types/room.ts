import type { BotLevel } from '@/types/game';

/** "open" shows the way in, "lobby" belongs to those who have a seat, and the others say why nobody can join. "limited" is the answer to too many wrong codes. */
export type RoomStatus =
    | 'open'
    | 'lobby'
    | 'full'
    | 'started'
    | 'expired'
    | 'unknown'
    | 'limited';

export type RoomSeat = {
    id: number;
    name: string;
    /** Null for a person. */
    botLevel: BotLevel | null;
    isHost: boolean;
    isYou: boolean;
};

export type RoomData = {
    id: string;
    /** Where the server tells of a new version. */
    channel: string;
    version: number;
    /** In seat order. */
    seats: RoomSeat[];
};

/** From App\Games\DestinationGoteborg\Rules, as the room page sends them. */
export type SeatLimits = { min: number; max: number };
