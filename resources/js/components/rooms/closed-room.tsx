import type { ReactNode } from 'react';
import { VisitErrorBanner } from '@/components/game/banner';
import { GameButton, LinkButton } from '@/components/game/controls';
import { NewGameLink } from '@/components/game/players';
import { CardPage } from '@/components/rooms/card-page';
import { FindRoomForm } from '@/components/rooms/find-room-form';
import { focusPageHeading } from '@/components/rooms/page-heading';
import { useVisit } from '@/hooks/use-visit';
import { create, show } from '@/routes/rooms';
import type { RoomStatus } from '@/types/room';

const CASES = {
    full: [
        'This room is full',
        'All places are taken. Ask the host to make room, then try again.',
    ],
    started: ['This game has started', 'You can no longer join it.'],
    expired: [
        'This room has closed',
        'Rooms close after 2 hours without activity. Ask for a new link, or create a room.',
    ],
    unknown: ['No room with this code', 'Check the code and try again.'],
    limited: ['Too many tries', 'Wait a minute and try again.'],
};

const RETRY_ERRORS = {
    offline: 'No connection. Try again.',
    server: 'Something went wrong. Try again.',
};

/** Why nobody can join, and what to do instead. */
export function ClosedRoom({
    code,
    status,
    banner,
}: {
    code: string;
    status: Exclude<RoomStatus, 'open' | 'lobby'>;
    banner?: ReactNode;
}) {
    const { visit, pending, error } = useVisit();
    const reason = error?.kind === 'limited' ? 'limited' : status;
    const [title, text] = CASES[reason];

    return (
        <CardPage title={title} banner={banner}>
            <p className="-mt-4">{text}</p>
            {reason === 'unknown' && <FindRoomForm code={code} />}
            {(reason === 'full' || reason === 'limited') && (
                <>
                    {error !== null && error.kind !== 'limited' && (
                        <VisitErrorBanner error={error} texts={RETRY_ERRORS} />
                    )}
                    <GameButton
                        isBusy={pending !== null}
                        onClick={() =>
                            visit('retry', show(code), {
                                // The page often stays the same.
                                onSuccess: focusPageHeading,
                                onFail: ({ kind }) => {
                                    if (kind === 'limited') {
                                        focusPageHeading();
                                    }
                                },
                            })
                        }
                    >
                        Try again
                    </GameButton>
                </>
            )}
            {reason === 'started' || reason === 'expired' ? (
                <LinkButton href={create()}>New game</LinkButton>
            ) : (
                <div className="-mt-4 text-center">
                    <NewGameLink isRoom>New game</NewGameLink>
                </div>
            )}
        </CardPage>
    );
}
