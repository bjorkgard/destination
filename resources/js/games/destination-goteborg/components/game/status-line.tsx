import { useEffect, useEffectEvent, useRef } from 'react';
import { PaperPanel } from '@/components/table/paper-panel';
import type { Announcement } from '@/hooks/use-announcements';
import { useSecondsLeft } from '@/hooks/use-seconds-left';
import {
    describeEvent,
    hasTurnLeft,
    isChoosingTrips,
    isWaiting,
    newRouteIds,
    statusOf,
} from '@/lib/game';
import { t, tc } from '@/lib/i18n';
import { LAST_SECONDS } from '@/lib/lamp';
import {
    FEW_SECONDS,
    lastSecondsLine,
    timeAnnouncement,
    timeLabel,
} from '@/lib/live';
import { cn } from '@/lib/utils';
import type { GameData, GameMap, Rules } from '@/types/game';
import { Announcements } from './announcements';

/** The page moves the focus to the title after the person's own move. */
export const STATUS_TITLE_ID = 'status-title';

type Position = {
    game: GameData;
    map: GameMap;
    rules: Rules;
    isSending: boolean;
};

/** Whose turn it is and what matters most about it. Leaves room at its end for the menu button of TableGrid. */
export function StatusLine({
    deadline,
    announcements,
    onAnnounce,
    ...position
}: Position & {
    /** When time is up, by the clock of this browser. Null when nobody has a time limit now. */
    deadline: number | null;
    announcements: Announcement[];
    onAnnounce: (text: string) => void;
}) {
    const { game, isSending } = position;
    const secondsLeft = useSecondsLeft(deadline);
    const { title, line } = statusText({ ...position, secondsLeft });
    const newCount = newRouteIds(game).length;

    return (
        <PaperPanel
            data-lamp="status"
            className="@container flex min-w-0 flex-col justify-center ps-3 pe-14 table-side:pe-3"
        >
            <div className="flex items-center justify-between gap-x-3 table-side:flex-wrap">
                <h1
                    id={STATUS_TITLE_ID}
                    tabIndex={-1}
                    className="min-w-0 rounded-sheet text-label wrap-break-word outline-none focus-visible:focus-table"
                >
                    <Told text={title} game={game} />
                </h1>
                {game.view.turnsLeft !== null && game.results === null && (
                    // On a phone on its side only screen readers get the line that says it.
                    <span
                        aria-hidden
                        className="hidden shrink-0 rounded-piece border border-key bg-brass px-1 text-xs/4 font-medium text-key table-side:inline-block"
                    >
                        {t('Last round')}
                    </span>
                )}
                {secondsLeft !== null && (
                    <Countdown
                        // Each deadline has announcements of its own.
                        key={game.deadline}
                        seconds={secondsLeft}
                        isOwn={!isWaiting(game)}
                        onAnnounce={onAnnounce}
                    />
                )}
            </div>
            <p className="text-small text-ink-soft table-side:sr-only">
                <Told text={line} game={game} />
            </p>
            {game.isRoom ? (
                <Announcements announcements={announcements} />
            ) : (
                <div role="status" aria-live="polite" className="sr-only">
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
        </PaperPanel>
    );
}

/** The title, and the first second line that applies, by section 9 of the game's table-design.md. */
export function statusText({
    game,
    map,
    rules,
    isSending,
    secondsLeft,
}: Position & { secondsLeft: number | null }): {
    title: string;
    line: string;
} {
    if (isSending) {
        return {
            title: t('Sending your move…'),
            line: game.isRoom
                ? t('The next player goes after your turn.')
                : t('The bots play after your turn.'),
        };
    }

    const { title, line } = statusOf(game);

    if (secondsLeft === 0) {
        return { title, line: t('Time is up. Getting the latest position…') };
    }

    if (
        secondsLeft !== null &&
        secondsLeft <= FEW_SECONDS &&
        !isWaiting(game)
    ) {
        return { title, line: lastSecondsLine(game.view.phase) };
    }

    if (game.view.turnsLeft !== null && game.results === null) {
        return {
            title,
            line: t('Last round. :turns', { turns: lastTurnText(game) }),
        };
    }

    return { title, line: newsOfOthers(game, map, rules) ?? line };
}

function lastTurnText(game: GameData): string {
    if (!isWaiting(game)) {
        return t('This is your last turn.');
    }

    // While a bot finishes the own turn, no turn is left after it.
    return game.view.activeSeat !== game.view.seat && hasTurnLeft(game.view)
        ? t('You have one turn left.')
        : t('You have no more turns.');
}

/** The latest that another did, or null when there is something else to say than that a turn goes on. */
function newsOfOthers(
    game: GameData,
    map: GameMap,
    rules: Rules,
): string | null {
    const { seat: person, phase, activeSeat } = game.view;

    if (
        !isWaiting(game) ||
        isChoosingTrips(phase) ||
        activeSeat === person ||
        game.seats[person].heldByBot
    ) {
        return null;
    }

    const event = game.events.findLast(
        ({ data }) => 'seat' in data && data.seat !== person,
    );

    if (event === undefined) {
        return null;
    }

    return event.type === 'route_claimed'
        ? t(':name claimed a route.', {
              name: game.seats[event.data.seat].name,
          })
        : describeEvent(event, game, map, rules);
}

/** A text on one line if it begins with the name of another player. Only that name is ever cut, and very large text wraps instead. */
function Told({ text, game }: { text: string; game: GameData }) {
    const name = game.seats.find(
        (seat, index) =>
            index !== game.view.seat && text.startsWith(`${seat.name} `),
    )?.name;

    return name === undefined ? (
        text
    ) : (
        <span className="flex @max-[11rem]:inline">
            <span className="truncate @max-[11rem]:whitespace-normal">
                {name}
            </span>
            <span className="shrink-0 whitespace-pre @max-[11rem]:whitespace-normal">
                {text.slice(name.length)}
            </span>
        </span>
    );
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
            data-lamp="clock"
            className={cn(
                'shrink-0 rounded-sheet text-[1.25rem]/none font-bold tabular-nums',
                isOwn && seconds <= FEW_SECONDS && 'text-danger-text',
                isOwn &&
                    seconds <= LAST_SECONDS &&
                    'px-1 ring-2 ring-danger-text',
            )}
        >
            <span className="sr-only">{t('Time left')}</span>{' '}
            {timeLabel(seconds)}
        </span>
    );
}
