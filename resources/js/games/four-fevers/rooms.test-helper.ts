import { isValidElement } from 'react';
import type { ReactElement, ReactNode } from 'react';
import type { RoomSeat } from '@/types/room';
import type { DifficultyOption, Room } from './types';

export const difficulties: DifficultyOption[] = [
    { value: 'introductory', epidemicCards: 4 },
    { value: 'standard', epidemicCards: 5 },
    { value: 'heroic', epidemicCards: 6 },
];

export const seatLimits = { min: 2, max: 4 };

export const anna: RoomSeat = {
    id: 1,
    name: 'Anna',
    botLevel: null,
    isHost: true,
    isYou: false,
};

export const bo: RoomSeat = { ...anna, id: 2, name: 'Bo', isHost: false };

export const bengt: RoomSeat = {
    ...bo,
    id: 3,
    name: 'Bengt',
    botLevel: 'easy',
};

export function roomOf(seats: RoomSeat[], others: Partial<Room> = {}): Room {
    return {
        id: 'r',
        channel: 'private-games.r',
        version: 1,
        difficulty: 'introductory',
        seats,
        ...others,
    };
}

/** What a page says, without its markup. */
export function textOf(html: string): string {
    return html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
}

/** The buttons, by what they say to a screen reader, without the one for the language. */
export function buttonsOf(html: string): string[] {
    return [...html.matchAll(/<button([^>]*)>(.*?)<\/button>/gs)]
        .filter(([, attributes]) => !attributes.includes(' lang='))
        .map(
            ([, attributes, content]) =>
                /aria-label="([^"]+)"/.exec(attributes)?.[1] ??
                textOf(content).trim(),
        );
}

export function linksOf(html: string): [string, string][] {
    return [...html.matchAll(/<a [^>]*href="([^"]+)"[^>]*>(.*?)<\/a>/gs)].map(
        ([, href, content]) => [href, textOf(content).trim()],
    );
}

/** The elements of a drawn component that a test asks for, in order. Parts that are components are not drawn. */
export function findAll(
    at: unknown,
    isWanted: (element: ReactElement<Record<string, any>>) => boolean,
): ReactElement<Record<string, any>>[] {
    if (Array.isArray(at)) {
        return at.flatMap((one) => findAll(one, isWanted));
    }

    if (!isValidElement<Record<string, ReactNode>>(at)) {
        return [];
    }

    return [
        ...(isWanted(at) ? [at] : []),
        ...Object.values(at.props).flatMap((prop) => findAll(prop, isWanted)),
    ];
}
