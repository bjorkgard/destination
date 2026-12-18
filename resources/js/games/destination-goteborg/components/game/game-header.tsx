import { Timer } from 'lucide-react';
import { useEffect, useEffectEvent, useRef } from 'react';
import { Announcements } from '@/games/destination-goteborg/components/game/announcements';
import type { Announcement } from '@/hooks/use-announcements';
import { useSecondsLeft } from '@/hooks/use-seconds-left';
import { isWaiting, newRouteIds, scoreOf, statusOf } from '@/lib/game';
import {
    FEW_SECONDS,
    lastSecondsLine,
    timeAnnouncement,
    timeLabel,
} from '@/lib/live';
import { cn } from '@/lib/utils';
import type { GameData } from '@/types/game';
import { t, tc } from '@/lib/i18n';

export function GameHeader({
    game,
    deadline,
    isSending,
    announcements,
    onAnnounce,
}: {
    game: GameData;
    /** When time is up, by the clock of this browser. Null when nobody has a time limit now. */
    deadline: number | null;
    isSending: boolean;
    announcements: Announcement[];
    onAnnounce: (text: string) => void;
}) {
    const { view } = game;
    const seconds = useSecondsLeft(deadline);
    const isOwn = !isWaiting(game);
    const { title, line } = status();
    const newCount = newRouteIds(game).length;

    return (
        <header className="flex min-h-14 shrink-0 items-center justify-between gap-4 px-4 py-1 text-white">
            <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-x-2">
                    <h1 className="min-w-0 text-base/5.5 font-semibold wrap-break-word">
                        {title}
                    </h1>
                    {seconds !== null && (
                        <Countdown
                            // Each deadline has announcements of its own.
                            key={game.deadline}
                            seconds={seconds}
                            isOwn={isOwn}
                            onAnnounce={onAnnounce}
                        />
                    )}
                </div>
                <p className="text-sm text-game-on-navy-muted">{line}</p>
            </div>
            {game.isRoom ? (
                <Announcements announcements={announcements} />
            ) : (
                <div role="status" className="sr-only">
                    <p>{title}</p>
                    <p>{line}</p>
                    {!isSending && newCount > 0 && (
                        <p>
                            {tc(
                                ':count new route claimed.|:count new routes claimed.',
                                newCount,
                            )}
                        </p>
                    )}
                </div>
            )}
            <div className="shrink-0 text-end text-sm tabular-nums lg:flex lg:gap-6 lg:text-base">
                <p>
                    {tc(
                        ':count car|:count cars',
                        view.seats[view.seat].carsLeft,
                    )}
                </p>
                <p>
                    {tc(':count point|:count points', scoreOf(game, view.seat))}
                </p>
            </div>
        </header>
    );

    function status(): { title: string; line: string } {
        if (isSending) {
            return {
                title: t('Sending your move…'),
                line: game.isRoom
                    ? t('The next player goes when your turn is over.')
                    : t('The bots play next if your turn is over.'),
            };
        }

        const current = statusOf(game);

        if (seconds === 0) {
            return {
                ...current,
                line: t('Time is up. Getting the latest position…'),
            };
        }

        return seconds !== null && seconds <= FEW_SECONDS && isOwn
            ? { ...current, line: lastSecondsLine(view.phase) }
            : current;
    }
}

function Countdown({
    seconds,
    isOwn,
    onAnnounce,
}: {
    seconds: number;
    /** Whether it is the person's own time that runs out. */
    isOwn: boolean;
    onAnnounce: (text: string) => void;
}) {
    /** The least that was shown. A better estimate of the server's clock can add a second again. */
    const least = useRef(seconds);

    const tell = useEffectEvent((now: number) => {
        const text = timeAnnouncement(least.current, now);
        least.current = Math.min(least.current, now);

        if (isOwn && text !== null) {
            onAnnounce(text);
        }
    });

    useEffect(() => tell(seconds), [seconds]);

    return (
        <span
            role="timer"
            className={cn(
                'flex h-5.5 items-center gap-1 rounded-md px-2 text-sm font-medium tabular-nums',
                isOwn &&
                    seconds <= FEW_SECONDS &&
                    'bg-game-warning-tint font-semibold text-game-navy',
            )}
        >
            <Timer className="size-4" aria-hidden />
            <span className="sr-only">{t('Time left')}</span>{' '}
            {timeLabel(seconds)}
        </span>
    );
}
