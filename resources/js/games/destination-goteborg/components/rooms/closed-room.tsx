import type { ReactNode } from 'react';
import { VisitErrorBanner } from '@/components/game/banner';
import { GameButton, LinkButton } from '@/components/game/controls';
import { NewGameLink } from '@/games/destination-goteborg/components/game/new-game-link';
import { CardPage } from '@/components/rooms/card-page';
import { FindRoomForm } from '@/games/destination-goteborg/components/rooms/find-room-form';
import { focusPageHeading } from '@/components/rooms/page-heading';
import { useVisit } from '@/hooks/use-visit';
import { create, show } from '@/routes/destination-goteborg/rooms';
import type { RoomStatus } from '@/types/room';
import { t } from '@/lib/i18n';

function reasonTexts(
    reason: Exclude<RoomStatus, 'open' | 'lobby'> | 'limited',
): [string, string] {
    switch (reason) {
        case 'full':
            return [
                t('This room is full'),
                t(
                    'All places are taken. Ask the host to make room, then try again.',
                ),
            ];
        case 'started':
            return [
                t('This game has started'),
                t('You can no longer join it.'),
            ];
        case 'expired':
            return [
                t('This room has closed'),
                t(
                    'Rooms close after 2 hours without activity. Ask for a new link, or create a room.',
                ),
            ];
        case 'unknown':
            return [
                t('No room with this code'),
                t('Check the code and try again.'),
            ];
        case 'limited':
            return [t('Too many tries'), t('Wait a minute and try again.')];
    }
}

const retryErrors = () => ({
    offline: t('No connection. Try again.'),
    server: t('Something went wrong. Try again.'),
});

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
    const [title, text] = reasonTexts(reason);

    return (
        <CardPage title={title} banner={banner}>
            <p className="-mt-4">{text}</p>
            {reason === 'unknown' && <FindRoomForm code={code} />}
            {(reason === 'full' || reason === 'limited') && (
                <>
                    {error !== null && error.kind !== 'limited' && (
                        <VisitErrorBanner error={error} texts={retryErrors()} />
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
                        {t('Try again')}
                    </GameButton>
                </>
            )}
            {reason === 'started' || reason === 'expired' ? (
                <LinkButton href={create()}>{t('New game')}</LinkButton>
            ) : (
                <div className="-mt-4 text-center">
                    <NewGameLink isRoom>{t('New game')}</NewGameLink>
                </div>
            )}
        </CardPage>
    );
}
