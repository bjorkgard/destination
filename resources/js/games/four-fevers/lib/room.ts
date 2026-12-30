import type { VisitError } from '@/hooks/use-visit';
import { t, tc } from '@/lib/i18n';
import type { Room } from '../types';
import { difficultyName } from './names';

const CODE_LENGTH = 6;

/** What a person types, as the server knows it. */
export function cleanCode(input: string): string {
    return input.replace(/[\s-]/g, '').toUpperCase();
}

/** Why a code cannot be right, or null. */
export function codeError(code: string): string | null {
    if (code.length !== CODE_LENGTH) {
        return t('A room code has :count characters.', {
            count: CODE_LENGTH,
        });
    }

    if (/[^A-Z0-9]/.test(code)) {
        return t('Room codes have only letters and digits. Check the code.');
    }

    return /[0O1IL]/.test(code)
        ? t('Room codes never contain 0, O, 1, I or L. Check the code.')
        : null;
}

/** With spaces, so that a screen reader says each character. */
export function spelledCode(code: string): string {
    return code.split('').join(' ');
}

export function isOlderRoom(shown: Room | null, next: Room | null): boolean {
    return shown !== null && next !== null && next.version < shown.version;
}

/** The room page when it was loaded again. */
export type RoomAnswer = {
    /** Null without a room to show. */
    version: number | null;
    /** What the server refused in a request before, by field. */
    errors: Record<string, string>;
};

/** What to say after a press without an answer, when the room page that was loaded again still shows the same view. */
export function unansweredError(
    answer: RoomAnswer | null,
    version: number,
): VisitError {
    if (answer === null) {
        return { kind: 'unconfirmed' };
    }

    if (Object.keys(answer.errors).length > 0) {
        return { kind: 'rejected', messages: answer.errors };
    }

    return { kind: answer.version === version ? 'offline' : 'outdated' };
}

/** What to announce when the people in the lobby or the difficulty change. */
export function roomNews(before: Room, after: Room, maxSeats: number): string {
    const missingIn = (other: Room) => {
        const ids = new Set(other.seats.map(({ id }) => id));

        return ({ id }: { id: number }) => !ids.has(id);
    };
    const changes = [
        ...after.seats
            .filter(missingIn(before))
            .map(({ name }) => t(':name joined.', { name })),
        ...before.seats
            .filter(missingIn(after))
            .map(({ name }) => t(':name left.', { name })),
    ];
    const host = after.seats.find(({ isHost }) => isHost);
    const wasHost = before.seats.some(
        ({ id, isHost }) => isHost && id === host?.id,
    );

    return [
        ...changes,
        ...(changes.length > 0
            ? [
                  tc(
                      ':seated of :count player.|:seated of :count players.',
                      maxSeats,
                      {
                          seated: after.seats.length,
                      },
                  ),
              ]
            : []),
        ...(host === undefined || wasHost || host.isYou
            ? []
            : [t(':name is now the host.', { name: host.name })]),
        // Only the host changes it, and need not hear it.
        ...(before.difficulty === after.difficulty ||
        before.seats.some(({ isHost, isYou }) => isHost && isYou)
            ? []
            : [
                  t('The match difficulty is now :difficulty.', {
                      difficulty: difficultyName(after.difficulty),
                  }),
              ]),
    ].join(' ');
}
