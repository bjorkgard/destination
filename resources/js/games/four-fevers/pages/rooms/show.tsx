import { router } from '@inertiajs/react';
import { TriangleAlert } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Banner } from '@/components/game/banner';
import { t } from '@/lib/i18n';
import { create } from '@/routes/four-fevers/rooms';
import type { RoomStatus, SeatLimits } from '@/types/room';
import { ClosedRoom } from '../../components/rooms/closed-room';
import { JoinRoom } from '../../components/rooms/join-room';
import { Lobby } from '../../components/rooms/lobby';
import { isOlderRoom } from '../../lib/room';
import type { DifficultyOption, Room as RoomData } from '../../types';

type Props = {
    code: string;
    status: RoomStatus;
    /** Only for a room that can be joined, or that the person is in. */
    room: RoomData | null;
    /** Only for a room that can be joined. */
    suggestedName: string | null;
    seatLimits: SeatLimits;
    difficulties: DifficultyOption[];
};

export default function ShowRoom(props: Props) {
    return <Room key={props.code} {...props} />;
}

/** One address for the way in, the lobby, and the reasons why nobody can join. A started game has its own address. */
function Room({
    code,
    status,
    room,
    suggestedName,
    seatLimits,
    difficulties,
}: Props) {
    const [shown, setShown] = useState({ status, room });
    const [isLeaving, setIsLeaving] = useState(false);
    /** How the person lost their seat while they were in the lobby. */
    const [loss, setLoss] = useState<'left' | 'removed' | 'closed' | null>(
        null,
    );

    const isNews =
        status !== shown.status || room?.version !== shown.room?.version;

    // Two requests can be answered in the wrong order.
    if (isNews && !isOlderRoom(shown.room, room)) {
        setShown({ status, room });

        if (status === 'lobby') {
            setLoss(null);
        } else if (shown.status === 'lobby') {
            setLoss(
                isLeaving
                    ? 'left'
                    : status === 'open' || status === 'full'
                      ? 'removed'
                      : 'closed',
            );
        }
    }

    // The answer to "Leave room" goes there too, but it can get lost or come after the news.
    useEffect(() => {
        if (loss === 'left') {
            router.visit(create());
        }
    }, [loss]);

    if (shown.status === 'lobby') {
        return (
            <Lobby
                code={code}
                room={shown.room!}
                seatLimits={seatLimits}
                difficulties={difficulties}
                onLeave={setIsLeaving}
            />
        );
    }

    const banner = loss === 'removed' && (
        <div className="overflow-hidden rounded-lg">
            <Banner tone="warning" icon={TriangleAlert}>
                {t('The host removed you from this room.')}
            </Banner>
        </div>
    );

    if (shown.status === 'open') {
        return (
            <JoinRoom
                code={code}
                room={shown.room!}
                suggestedName={suggestedName ?? ''}
                seatLimits={seatLimits}
                banner={banner}
            />
        );
    }

    return (
        <ClosedRoom
            code={code}
            // A room that was there and is gone was closed. The code was right.
            status={
                shown.status === 'unknown' && loss !== null
                    ? 'expired'
                    : shown.status
            }
            banner={banner}
        />
    );
}
