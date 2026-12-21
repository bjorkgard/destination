import { Users, WifiOff, X } from 'lucide-react';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { Announcements } from '@/games/destination-goteborg/components/game/announcements';
import {
    Banner,
    BannerButton,
    VisitErrorBanner,
} from '@/components/game/banner';
import {
    GameButton,
    focusRing,
    ignoreHeldEnter,
} from '@/components/game/controls';
import { CardPage } from '@/components/rooms/card-page';
import { focusPageHeading } from '@/components/rooms/page-heading';
import { RoomCode } from '@/games/destination-goteborg/components/rooms/room-code';
import { SeatRow } from '@/games/destination-goteborg/components/rooms/seat-row';
import { ShareRoom } from '@/components/rooms/share-room';
import { useAnnouncements } from '@/hooks/use-announcements';
import { useFocusFallback } from '@/hooks/use-focus-fallback';
import { useUpdates } from '@/hooks/use-updates';
import { useVisit } from '@/hooks/use-visit';
import type { VisitError } from '@/hooks/use-visit';
import { isStrayPress } from '@/lib/game';
import { isLeaveUnknown } from '@/lib/live';
import { reloadRoom } from '@/games/destination-goteborg/lib/reload-room';
import {
    roomNews,
    unansweredError,
} from '@/games/destination-goteborg/lib/room';
import { cn } from '@/lib/utils';
import { start } from '@/routes/destination-goteborg/rooms';
import { destroy, store } from '@/routes/destination-goteborg/rooms/seats';
import type { BotLevel } from '@/types/game';
import type { RoomData, RoomSeat, SeatLimits } from '@/types/room';
import { t } from '@/lib/i18n';

const SEATS_HEADING_ID = 'seats-heading';
const STATUS_ID = 'room-status';

/** Where people wait until the host starts the game. */
export function Lobby({
    code,
    room,
    seatLimits,
    onLeave,
}: {
    code: string;
    room: RoomData;
    seatLimits: SeatLimits;
    /** Tells with every press whether the person is on the way out, and when that failed for certain. */
    onLeave: (isLeaving: boolean) => void;
}) {
    const { seats } = room;
    const host = seats.find(({ isHost }) => isHost)!;
    const isHost = host.isYou;
    const isFull = seats.length === seatLimits.max;
    const canStart = seats.length >= seatLimits.min;

    const [isNewHost, setIsNewHost] = useState(false);
    const { visit, pending, error, clearError } = useVisit();
    const isBusy = pending !== null;
    const { announcements, announce } = useAnnouncements();
    const focusFallback = useFocusFallback(SEATS_HEADING_ID);
    const { isLost, isAsking, askNow } = useUpdates({
        channel: room.channel,
        version: room.version,
        isPaused: isBusy,
        request: reloadRoom,
        onAnswer: (_, isBack) => {
            if (isBack && !isBackTold.current) {
                announce(t('Connected again.'));
            }

            isBackTold.current = false;
        },
    });
    const told = useRef(room);
    /** Whether the news of the answer that ended a lost connection began with that. The new room can show before its answer counts. */
    const isBackTold = useRef(false);
    /** When the buttons last moved, or a stray press was ignored. */
    const quietSince = useRef(-Infinity);

    const handleChange = useEffectEvent(() => {
        const before = told.current;
        told.current = room;
        quietSince.current = performance.now();

        if (isLost && before !== room) {
            isBackTold.current = true;
            announce(t('Connected again.'));
        }

        // What the person could not do may have happened now, and "Nothing was changed" is no longer true.
        if (error?.kind === 'offline' || error?.kind === 'unconfirmed') {
            clearError();
        }

        announce(roomNews(before, room, seatLimits.max));

        if (isHost && !before.seats.some((seat) => seat.isHost && seat.isYou)) {
            setIsNewHost(true);
        }
    });

    useEffect(() => handleChange(), [room]);

    function isStray(): boolean {
        const now = performance.now();

        if (!isStrayPress(now, quietSince.current)) {
            return false;
        }

        quietSince.current = now;

        return true;
    }

    /** Every button that changes the room goes through here. */
    function press(
        name: string,
        route: Parameters<typeof visit>[1],
        data?: { bot: BotLevel },
    ) {
        if (isStray()) {
            return;
        }

        onLeave(name === 'leave');
        visit(name, route, {
            data,
            preserveScroll: true,
            findOut: async () =>
                unansweredError(await reloadRoom(), room.version),
            onFail: (error) => {
                // A leave that may have happened stays wished for, so the page does not call it a removal.
                if (name !== 'leave' || !isLeaveUnknown(error)) {
                    onLeave(false);
                }

                // Asking goes on every few seconds after a failed request, also while the socket seems open.
                if (
                    error.kind === 'forbidden' ||
                    error.kind === 'unconfirmed'
                ) {
                    askNow();
                }
            },
        });
    }

    const own = seats.find(({ isYou }) => isYou)!;
    const addBot = (level: BotLevel, label: string) => (
        <GameButton
            variant="outline"
            isBusy={pending === level}
            isDisabled={isBusy || isFull}
            onClick={() => press(level, store(code), { bot: level })}
        >
            {label}
        </GameButton>
    );

    return (
        <CardPage
            title={t('Room :code', { code })}
            heading={
                <>
                    {t('Room')} <RoomCode code={code} />
                </>
            }
            banner={banner()}
            onKeyDownCapture={ignoreHeldEnter}
            {...focusFallback}
        >
            <p id={STATUS_ID} className="-mt-4">
                {isHost
                    ? canStart
                        ? t('Start when everyone is here.')
                        : t(
                              'Share the link or add a bot. You need at least 2 players.',
                          )
                    : t('Waiting for :name to start the game.', {
                          name: host.name,
                      })}
            </p>
            <ShareRoom code={code} isStray={isStray} />
            <section>
                <h2
                    id={SEATS_HEADING_ID}
                    tabIndex={-1}
                    className={cn(
                        'rounded-sm text-base/5.5 font-semibold',
                        focusRing,
                    )}
                >
                    {t('Players (:seated of :max)', {
                        seated: seats.length,
                        max: seatLimits.max,
                    })}
                </h2>
                <ul className="mt-1 divide-y divide-border">
                    {seats.map((seat, index) => (
                        <SeatRow key={seat.id} seat={seat} number={index}>
                            {isHost && !seat.isHost && removeButton(seat)}
                        </SeatRow>
                    ))}
                </ul>
            </section>
            {isHost && (
                <div className="flex flex-col gap-2">
                    <div className="grid grid-cols-2 gap-2 max-[20rem]:grid-cols-1">
                        {addBot('easy', t('Add easy bot'))}
                        {addBot('normal', t('Add normal bot'))}
                    </div>
                    <p className="text-sm text-game-muted">
                        {isFull
                            ? t(
                                  'The room is full. Remove someone to add a bot.',
                              )
                            : t(
                                  'Easy makes simple choices. Normal plans its trips.',
                              )}
                    </p>
                </div>
            )}
            <div className="flex flex-col gap-2">
                {isHost && (
                    <GameButton
                        aria-describedby={canStart ? undefined : STATUS_ID}
                        isBusy={pending === 'start'}
                        isDisabled={isBusy || !canStart}
                        onClick={() => press('start', start(code))}
                    >
                        {pending === 'start' ? t('Starting…') : t('Start game')}
                    </GameButton>
                )}
                <GameButton
                    variant="ghost"
                    isBusy={pending === 'leave'}
                    isDisabled={isBusy}
                    onClick={() =>
                        press('leave', destroy({ room: code, seat: own.id }))
                    }
                >
                    {pending === 'leave' ? t('Leaving…') : t('Leave room')}
                </GameButton>
            </div>
            <Announcements announcements={announcements} />
        </CardPage>
    );

    function removeButton({ id, name }: RoomSeat) {
        const isRemoving = pending === `remove-${id}`;

        return (
            <GameButton
                variant="ghost"
                aria-label={t('Remove :name', { name })}
                isBusy={isRemoving}
                isDisabled={isBusy}
                onClick={() =>
                    press(`remove-${id}`, destroy({ room: code, seat: id }))
                }
                className="size-11 shrink-0 p-0 has-[>svg]:px-0"
            >
                {!isRemoving && <X className="size-5" aria-hidden />}
            </GameButton>
        );
    }

    function banner() {
        if (error !== null) {
            return <VisitErrorBanner error={error} texts={errorTexts(error)} />;
        }

        if (isLost) {
            return (
                <div className="overflow-hidden rounded-lg">
                    <Banner
                        tone="warning"
                        icon={WifiOff}
                        action={
                            <BannerButton isBusy={isAsking} onClick={askNow}>
                                {t('Try now')}
                            </BannerButton>
                        }
                    >
                        {t('Connection lost. Trying again…')}
                    </Banner>
                </div>
            );
        }

        return (
            isNewHost && (
                <div className="overflow-hidden rounded-lg">
                    <Banner
                        tone="warning"
                        icon={Users}
                        action={
                            <BannerButton
                                onClick={() => {
                                    if (!isStray()) {
                                        setIsNewHost(false);
                                        focusPageHeading();
                                    }
                                }}
                            >
                                {t('OK')}
                            </BannerButton>
                        }
                    >
                        {t(
                            'You are now the host. You can add bots and start the game.',
                        )}
                    </Banner>
                </div>
            )
        );
    }
}

function errorTexts(error: VisitError) {
    return {
        offline: t('No connection. Nothing was changed. Try again.'),
        server: t('Something went wrong. Nothing was changed. Try again.'),
        unconfirmed: t(
            'No connection. We could not confirm the change. Try again.',
        ),
        outdated: t('The room had changed. This is how it is now.'),
        forbidden: t('Only the host can do that.'),
        // The server says whether there were too many players or too few.
        rejected:
            error.kind === 'rejected'
                ? Object.values(error.messages)[0]
                : undefined,
    };
}
