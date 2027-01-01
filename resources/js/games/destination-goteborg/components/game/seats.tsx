import { Bot, Check, RectangleVertical, TramFront } from 'lucide-react';
import { useState } from 'react';
import type { ReactNode } from 'react';
import { PlayerAvatar } from '@/components/players/avatar';
import { Piece } from '@/components/table/piece';
import {
    SheetDialog,
    SheetDialogContent,
    SheetDialogTrigger,
} from '@/components/table/sheet-dialog';
import { TableSurface } from '@/components/table/table-surface';
import { botLevelName, botName } from '@/lib/bot-level';
import { isChoosing, scoreOf, signed } from '@/lib/game';
import { t, tc } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import type { GameData } from '@/types/game';
import { moveFocus } from './arrow-focus';

/** From this many cars on, another player is close to ending the game. */
const FEW_CARS = 5;

/** Everyone in turn order, starting with the person. */
function seatsFromOwn({ view: { seat, turnOrder } }: GameData): number[] {
    const start = turnOrder.indexOf(seat);

    return [...turnOrder.slice(start), ...turnOrder.slice(0, start)];
}

/** Everyone at the table, by section 10 of the game's table-design.md. A press on a seat opens its sheet. */
export function Seats({ game }: { game: GameData }) {
    const seats = seatsFromOwn(game);
    /** The seat that Tab reaches. The arrow keys go on from it. */
    const [tabStop, setTabStop] = useState(seats[0]);

    return (
        <section aria-label={t('Players')}>
            {/* At most five in a row, so that fewer keep their width. Large text makes more rows. */}
            <ul className="grid grid-cols-[repeat(auto-fill,minmax(max(var(--seat-least),(100%-4*var(--seat-gap))/5.01),1fr))] gap-(--seat-gap) [--seat-gap:6px] [--seat-least:4rem] table-tablet-low:[--seat-least:6.75rem] table-tablet:[--seat-gap:10px] table-tablet:[--seat-least:6.75rem] table-wide:[--seat-gap:16px] table-wide:[--seat-least:6.75rem] table-board:[--seat-gap:8px] table-board:[--seat-least:8.5rem] table-column:[--seat-gap:4px] table-column:[--seat-least:5.75rem]">
                {seats.map((seat) => (
                    <li
                        key={seat}
                        aria-current={
                            seat === game.view.activeSeat || undefined
                        }
                    >
                        <TableSurface
                            material="felt"
                            data-lamp={`seat-${seat}`}
                            data-acting={isActing(game, seat) || undefined}
                            className="@container rounded-piece shadow-rest focus-within:z-1"
                        >
                            <SheetDialog>
                                <SheetDialogTrigger
                                    aria-label={seatName(game, seat)}
                                    tabIndex={seat === tabStop ? 0 : -1}
                                    onFocus={() => setTabStop(seat)}
                                    onKeyDown={(event) =>
                                        moveFocus(
                                            event,
                                            event.currentTarget.closest('ul')!,
                                        )
                                    }
                                    className="relative grid min-h-11 w-full cursor-pointer grid-cols-[auto_auto_1fr] content-center items-center gap-x-1 rounded-piece px-0.5 text-start outline-none [--text-score:1.25rem] [grid-template-areas:'marker_score_score'_'counts_counts_counts'] hover:bg-white/10 focus-visible:focus-table @min-[6.5rem]:px-1.5 @min-[6.5rem]:[grid-template-areas:'marker_name_name'_'counts_counts_score'] @min-[10.5rem]:gap-x-2 @min-[10.5rem]:px-2 @min-[10.5rem]:[grid-template-areas:'marker_name_name'_'marker_counts_score'] table-tablet:min-h-16 table-wide:min-h-16 table-wide:[--text-score:1.75rem] table-board:min-h-[64px] table-board:grid-cols-[auto_1fr_auto] table-board:[--text-score:1.5rem] table-board:[grid-template-areas:'marker_name_score'_'marker_counts_score'] table-column:min-h-[52px] table-column:px-0.5 table-column:[--text-score:1.25rem] table-column:[grid-template-areas:'marker_name_name'_'counts_counts_score']"
                                >
                                    <SeatFace game={game} seat={seat} />
                                </SheetDialogTrigger>
                                <SheetDialogContent
                                    title={game.seats[seat].name}
                                >
                                    <SeatFacts game={game} seat={seat} />
                                </SheetDialogContent>
                            </SheetDialog>
                            {/* An object of its own, so that it can land. */}
                            {isActing(game, seat) && (
                                <span
                                    aria-hidden
                                    data-ring=""
                                    className="pointer-events-none absolute inset-0 rounded-[inherit] shadow-[0_0_0_1px_var(--color-key),0_0_0_4px_var(--color-brass),0_0_0_5px_var(--color-key)]"
                                />
                            )}
                        </TableSurface>
                    </li>
                ))}
            </ul>
        </section>
    );
}

/** Whether the table waits for this seat. While first trips are chosen that can be several. */
function isActing({ view }: GameData, seat: number): boolean {
    return view.phase === 'starting_trips'
        ? isChoosing(view, seat)
        : view.activeSeat === seat;
}

/** While first trips are chosen. */
function isReady({ view }: GameData, seat: number): boolean {
    return view.phase === 'starting_trips' && !isChoosing(view, seat);
}

/** The name for a screen reader: all that the seat shows. */
function seatName(game: GameData, seat: number): string {
    const { name, heldByBot } = game.seats[seat];
    const { points, cars, cards } = seatFacts(game, seat);

    return [
        name,
        heldByBot && whoPlays(game, seat),
        isActing(game, seat) && t('Choosing'),
        isReady(game, seat) && t('Ready'),
        points,
        cars,
        cards,
    ]
        .filter(Boolean)
        .join(', ');
}

function seatFacts(game: GameData, seat: number) {
    const { carsLeft, cardCount, tripCount } = game.view.seats[seat];

    return {
        points: tc(':count point|:count points', scoreOf(game, seat)),
        cars: tc(':count car|:count cars', carsLeft),
        cards: tc(':count card|:count cards', cardCount),
        trips: tc(':count trip|:count trips', tripCount),
    };
}

/** That a bot plays a seat, and since when: from the start, or because the person is away or has left. Null for a person. */
function whoPlays(game: GameData, seat: number): string | null {
    const { botLevel, heldByBot, left } = game.seats[seat];

    if (heldByBot) {
        return left ? t('Left. Bot is playing') : t('Bot is playing');
    }

    if (botLevel === null) {
        return null;
    }

    return game.isRoom ? botName(botLevel) : botLevelName(botLevel);
}

function SeatFace({ game, seat }: { game: GameData; seat: number }) {
    const { name, heldByBot } = game.seats[seat];
    const { carsLeft, cardCount } = game.view.seats[seat];
    const score = signed(scoreOf(game, seat));

    return (
        <>
            <span className="relative size-5 [grid-area:marker] table-tablet:size-6 table-wide:size-8 table-board:size-6 table-column:size-4">
                <Piece
                    seat={seat}
                    isMarker
                    className={cn(
                        'block size-full',
                        // Lies on its side, so that half the place is free for the bot.
                        heldByBot && 'origin-bottom scale-y-45',
                    )}
                />
                {heldByBot && (
                    <Bot
                        className="absolute inset-x-0 top-0 mx-auto size-[55%]"
                        aria-hidden
                    />
                )}
                {isReady(game, seat) && (
                    <Check
                        className="absolute -end-1 -top-1 size-3.5 rounded-full border border-key bg-card-stock text-key table-column:size-2.5"
                        strokeWidth={4}
                        aria-hidden
                    />
                )}
            </span>
            <span className="hidden truncate text-label [grid-area:name] @min-[6.5rem]:block table-column:block">
                {name}
            </span>
            <span className="flex items-center gap-1 text-count tabular-nums [grid-area:counts] table-column:[&_svg]:size-3">
                <Count
                    icon={<TramFront className="size-3.5" aria-hidden />}
                    className={
                        seat !== game.view.seat && carsLeft <= FEW_CARS
                            ? 'rounded-full border border-key bg-enamel-white px-1 text-key'
                            : undefined
                    }
                >
                    {carsLeft}
                </Count>
                <Count
                    icon={
                        <RectangleVertical className="size-3.5" aria-hidden />
                    }
                >
                    {cardCount}
                </Count>
            </span>
            <span className="text-end text-score tabular-nums [grid-area:score]">
                {/* Points for a route travel here. */}
                <span
                    data-score=""
                    className={cn(
                        'inline-block',
                        // The narrowest seat has no room for three signs of full size.
                        score.length > 2 && 'table-column:text-base/none',
                    )}
                >
                    {score}
                </span>
            </span>
        </>
    );
}

function Count({
    icon,
    className,
    children,
}: {
    icon: ReactNode;
    className?: string;
    children: number;
}) {
    return (
        <span className={cn('inline-flex items-center gap-px', className)}>
            {children}
            {icon}
        </span>
    );
}

/** What a seat has no room for, under the player's name. */
export function SeatFacts({ game, seat }: { game: GameData; seat: number }) {
    const { name, avatar } = game.seats[seat];
    const { points, cars, cards, trips } = seatFacts(game, seat);
    const player = whoPlays(game, seat);

    return (
        <div className="flex items-center gap-4">
            <PlayerAvatar
                handle={name}
                avatar={avatar}
                className="size-20 text-title"
            />
            <div className="min-w-0">
                {player !== null && (
                    <p className="text-label text-ink-soft">{player}</p>
                )}
                <ul className="flex flex-wrap gap-x-6 gap-y-1 text-body tabular-nums">
                    {[points, cars, cards, trips].map((fact) => (
                        <li key={fact}>{fact}</li>
                    ))}
                </ul>
            </div>
        </div>
    );
}
