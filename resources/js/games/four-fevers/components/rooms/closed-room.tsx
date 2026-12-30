import type { ReactNode } from 'react';
import { VisitErrorBanner } from '@/components/game/banner';
import { CardPage } from '@/components/rooms/card-page';
import { focusPageHeading } from '@/components/rooms/page-heading';
import { TactileButton } from '@/components/table/tactile-button';
import { useVisit } from '@/hooks/use-visit';
import { t } from '@/lib/i18n';
import { create, show } from '@/routes/four-fevers/rooms';
import type { RoomStatus } from '@/types/room';
import { FindRoomForm } from './find-room-form';

function reasonTexts(
    reason: Exclude<RoomStatus, 'open' | 'lobby'>,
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
                    <TactileButton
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
                    </TactileButton>
                </>
            )}
            <TactileButton
                href={create()}
                variant={
                    reason === 'started' || reason === 'expired'
                        ? 'blue'
                        : 'white'
                }
            >
                {t('New game')}
            </TactileButton>
        </CardPage>
    );
}
