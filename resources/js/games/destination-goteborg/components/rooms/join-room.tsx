import type { ReactNode } from 'react';
import { GuideOffer } from '@/games/destination-goteborg/components/game/guide-links';
import { CardPage } from '@/components/rooms/card-page';
import { NameForm } from '@/games/destination-goteborg/components/rooms/name-form';
import { RoomCode } from '@/games/destination-goteborg/components/rooms/room-code';
import { SeatRow } from '@/games/destination-goteborg/components/rooms/seat-row';
import { reloadRoom } from '@/games/destination-goteborg/lib/reload-room';
import { unansweredError } from '@/games/destination-goteborg/lib/room';
import { store } from '@/routes/destination-goteborg/rooms/seats';
import type { RoomData, SeatLimits } from '@/types/room';
import { t } from '@/lib/i18n';

function joinErrors() {
    const notJoined = t('No connection. You have not joined. Try again.');

    return {
        offline: notJoined,
        // Others came or went, but this page shows only to a person without a seat.
        outdated: notJoined,
        unconfirmed: t(
            'No connection. We could not confirm that you joined. Try again.',
        ),
        server: t('Something went wrong. You have not joined. Try again.'),
        limited: t('Too many tries. Wait a minute and try again.'),
    };
}

/** For a person who has the link but no seat. */
export function JoinRoom({
    code,
    room,
    suggestedName,
    seatLimits,
    banner,
}: {
    code: string;
    room: RoomData;
    suggestedName: string;
    seatLimits: SeatLimits;
    banner?: ReactNode;
}) {
    return (
        <CardPage
            title={t('Join room')}
            heading={
                <>
                    {t('Join room')} <RoomCode code={code} />
                </>
            }
            banner={
                <>
                    <GuideOffer />
                    {banner}
                </>
            }
        >
            <section>
                <h2 className="text-base/5.5 font-semibold">
                    {t('In the room (:seated of :max)', {
                        seated: room.seats.length,
                        max: seatLimits.max,
                    })}
                </h2>
                <ul className="mt-1 divide-y divide-border">
                    {room.seats.map((seat, index) => (
                        <SeatRow key={seat.id} seat={seat} number={index} />
                    ))}
                </ul>
            </section>
            <NameForm
                route={store(code)}
                suggestedName={suggestedName}
                label={t('Join room')}
                busyLabel={t('Joining…')}
                errorTexts={joinErrors()}
                findOut={async () =>
                    unansweredError(await reloadRoom(), room.version)
                }
            />
        </CardPage>
    );
}
