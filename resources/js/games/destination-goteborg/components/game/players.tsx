import { Link } from '@inertiajs/react';
import { Bot, Check } from 'lucide-react';
import { PlayerMarker } from '@/components/game/badges';
import { HowToPlayLink } from '@/games/destination-goteborg/components/game/guide-links';
import {
    PanelHeading,
    focusRing,
    rowClass,
    rowNameClass,
} from '@/components/game/controls';
import { LeaveGame } from '@/games/destination-goteborg/components/game/leave-game';
import { LanguageSwitch } from '@/components/language-switch';
import { describeEvent, isChoosing, scoreOf } from '@/lib/game';
import { cn } from '@/lib/utils';
import { create } from '@/routes/destination-goteborg/play';
import { create as createRoom } from '@/routes/destination-goteborg/rooms';
import type { GameData, GameMap, Rules } from '@/types/game';
import { t, tc } from '@/lib/i18n';

/** From this many cars on, another player is close to ending the game. */
const FEW_CARS = 5;

/** Everyone in turn order, starting with the person. */
function seatsFromOwn({ view: { seat, turnOrder } }: GameData): number[] {
    const start = turnOrder.indexOf(seat);

    return [...turnOrder.slice(start), ...turnOrder.slice(0, start)];
}

export function PlayerList({ game }: { game: GameData }) {
    const { seat: person, seats, activeSeat } = game.view;

    return (
        <ul>
            {seatsFromOwn(game).map((seat) => {
                const { carsLeft, cardCount, tripCount } = seats[seat];
                // Against bots only it is always the person's turn.
                const isActive = game.isRoom && seat === activeSeat;

                return (
                    <li
                        key={seat}
                        aria-current={isActive || undefined}
                        className={cn(
                            '-mx-2 flex min-h-11 items-center gap-3 rounded-lg px-2 py-1',
                            isActive && 'bg-game-tint',
                        )}
                    >
                        <PlayerMarker seat={seat} className="size-6" />
                        <div className="min-w-0 flex-1">
                            <p className="flex items-baseline justify-between gap-x-2 max-[20rem]:flex-wrap">
                                <span className="flex min-w-0 flex-wrap items-baseline gap-x-2">
                                    <span className="min-w-0 font-medium wrap-break-word">
                                        {game.seats[seat].name}
                                    </span>
                                    <SeatPlayer game={game} seat={seat} />
                                </span>
                                <span className="ms-auto shrink-0 tabular-nums">
                                    {tc(
                                        ':count point|:count points',
                                        scoreOf(game, seat),
                                    )}
                                </span>
                            </p>
                            <p className="text-sm text-game-muted tabular-nums">
                                {isActive && (
                                    <>
                                        <span className="font-semibold text-game-navy">
                                            {t('Choosing')}
                                        </span>
                                        {' · '}
                                    </>
                                )}
                                <span
                                    className={cn(
                                        seat !== person &&
                                            carsLeft <= FEW_CARS &&
                                            'font-semibold text-game-navy',
                                    )}
                                >
                                    {tc(':count car|:count cars', carsLeft)}
                                </span>
                                {` · ${tc(':count card|:count cards', cardCount)} · ${tc(':count trip|:count trips', tripCount)}`}
                            </p>
                        </div>
                    </li>
                );
            })}
        </ul>
    );
}

/** Says that a bot plays a seat, and since when: from the start, or because the person is away or has left. */
function SeatPlayer({ game, seat }: { game: GameData; seat: number }) {
    const { botLevel, heldByBot, left } = game.seats[seat];

    if (heldByBot) {
        return (
            <span className="flex items-center gap-1 text-sm text-game-muted">
                <Bot className="size-4 shrink-0" aria-hidden />
                {left ? t('Left. Bot is playing') : t('Bot is playing')}
            </span>
        );
    }

    return (
        botLevel !== null && (
            <span className="text-sm text-game-muted">
                {botLevelName(botLevel, game.isRoom)}
            </span>
        )
    );
}

function botLevelName(level: 'easy' | 'normal', isRoom: boolean): string {
    if (level === 'easy') {
        return isRoom ? t('Easy bot') : t('Easy');
    }

    return isRoom ? t('Normal bot') : t('Normal');
}

/** Who is still choosing, for a person who has chosen their starting trips. */
export function StartingTripsWait({ game }: { game: GameData }) {
    return (
        <div className="flex flex-col gap-3">
            <PanelHeading>{t('Your trips are chosen')}</PanelHeading>
            <p>{t('The first turn starts when everyone has chosen.')}</p>
            <ul>
                {seatsFromOwn(game).map((seat) => (
                    <li key={seat} className="flex min-h-11 items-center gap-3">
                        <PlayerMarker seat={seat} className="size-6" />
                        <span className={cn(rowNameClass, 'font-medium')}>
                            {game.seats[seat].name}
                        </span>
                        {isChoosing(game.view, seat) ? (
                            <span className="text-sm text-game-muted">
                                {t('Choosing…')}
                            </span>
                        ) : (
                            <span className="flex items-center gap-1 text-sm text-game-success">
                                <Check className="size-4" aria-hidden />
                                {t('Ready')}
                            </span>
                        )}
                    </li>
                ))}
            </ul>
        </div>
    );
}

export function EventLog({
    game,
    map,
    rules,
    isGuide = false,
    onSelectRoute,
    onLeave,
}: {
    game: GameData;
    map: GameMap;
    rules: Rules;
    /** The guide has its own way out, and no address to come back to. */
    isGuide?: boolean;
    onSelectRoute: (routeId: string) => void;
    onLeave: (isLeaving: boolean, isUnknown?: boolean) => void;
}) {
    const listed = game.events.flatMap((event) => {
        const text = describeEvent(event, game, map, rules);

        return text === null ? [] : [{ event, text }];
    });

    return (
        <>
            {listed.length === 0 ? (
                <p>{t('Nothing has happened yet.')}</p>
            ) : (
                <ol className="flex flex-col text-sm">
                    {listed.map(({ event, text }) => (
                        <li key={event.sequence}>
                            {event.type === 'route_claimed' ? (
                                <button
                                    type="button"
                                    onClick={() =>
                                        onSelectRoute(event.data.routeId)
                                    }
                                    className={cn(
                                        rowClass,
                                        'min-h-11 wrap-anywhere text-game-blue',
                                    )}
                                >
                                    {text}
                                </button>
                            ) : (
                                <p className="px-2.5 py-1.5">{text}</p>
                            )}
                        </li>
                    ))}
                </ol>
            )}
            {!isGuide && (
                <div className="border-t border-border pt-2 text-sm">
                    {game.isRoom && game.results === null ? (
                        <LeaveGame gameId={game.id} onLeave={onLeave} />
                    ) : (
                        <div className="flex flex-col items-start">
                            <NewGameLink isRoom={game.isRoom}>
                                {t('New game')}
                            </NewGameLink>
                            <HowToPlayLink />
                        </div>
                    )}
                    {!game.isRoom && (
                        <p className="text-game-muted">
                            {t('This game stays at its current address.')}
                        </p>
                    )}
                    <fieldset className="mt-3">
                        <legend className="font-semibold">
                            {t('Language')}
                        </legend>
                        <LanguageSwitch className="-ms-2" />
                    </fieldset>
                </div>
            )}
        </>
    );
}

/** To the start page for games with friends, or for games against bots. */
export function NewGameLink({
    id,
    isRoom = false,
    children,
}: {
    id?: string;
    isRoom?: boolean;
    children: string;
}) {
    return (
        <Link
            id={id}
            href={isRoom ? createRoom() : create()}
            className={cn(
                'inline-flex min-h-11 items-center rounded-md text-base font-medium text-game-blue underline underline-offset-4',
                focusRing,
            )}
        >
            {children}
        </Link>
    );
}
