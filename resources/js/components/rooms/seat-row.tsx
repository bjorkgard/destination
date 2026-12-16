import type { ReactNode } from 'react';
import { PlayerMarker } from '@/components/game/badges';
import type { RoomSeat } from '@/types/room';
import { t } from '@/lib/i18n';

/** One player in a room, with a place for the button that removes them. */
export function SeatRow({
    seat: { name, botLevel, isHost, isYou },
    number,
    children,
}: {
    seat: RoomSeat;
    number: number;
    children?: ReactNode;
}) {
    const tags = [
        ...(isHost ? [t('Host')] : []),
        ...(isYou ? [t('You')] : []),
        ...(botLevel === null
            ? []
            : [botLevel === 'easy' ? t('Easy bot') : t('Normal bot')]),
    ];

    return (
        <li className="flex min-h-14 items-center gap-3 py-1">
            <PlayerMarker seat={number} className="size-6" />
            <p className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-3">
                <span className="min-w-0 font-medium wrap-break-word">
                    {name}
                </span>
                {tags.length > 0 && (
                    <span className="text-sm text-game-muted">
                        {tags.join(' · ')}
                    </span>
                )}
            </p>
            {children}
        </li>
    );
}
