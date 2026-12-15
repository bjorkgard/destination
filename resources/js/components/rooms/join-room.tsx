import type { ReactNode } from 'react';
import { CardPage } from '@/components/rooms/card-page';
import { NameForm } from '@/components/rooms/name-form';
import { RoomCode } from '@/components/rooms/room-code';
import { SeatRow } from '@/components/rooms/seat-row';
import { reloadRoom } from '@/lib/reload-room';
import { unansweredError } from '@/lib/room';
import { store } from '@/routes/rooms/seats';
import type { RoomData, SeatLimits } from '@/types/room';

const NOT_JOINED = 'No connection. You have not joined. Try again.';

const JOIN_ERRORS = {
    offline: NOT_JOINED,
    // Others came or went, but this page shows only to a person without a seat.
    outdated: NOT_JOINED,
    unconfirmed:
        'No connection. We could not confirm that you joined. Try again.',
    server: 'Something went wrong. You have not joined. Try again.',
    limited: 'Too many tries. Wait a minute and try again.',
};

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
            title="Join room"
            heading={
                <>
                    Join room <RoomCode code={code} />
                </>
            }
            banner={banner}
        >
            <section>
                <h2 className="text-base/5.5 font-semibold">
                    {`In the room (${room.seats.length} of ${seatLimits.max})`}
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
                label="Join room"
                busyLabel="Joining…"
                errorTexts={JOIN_ERRORS}
                findOut={async () =>
                    unansweredError(await reloadRoom(), room.version)
                }
            />
        </CardPage>
    );
}
