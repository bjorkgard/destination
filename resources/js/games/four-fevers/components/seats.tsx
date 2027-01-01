import { Bot } from 'lucide-react';
import type { ReactNode } from 'react';
import { t, tc } from '@/lib/i18n';
import { timeLabel } from '@/lib/live';
import { cn } from '@/lib/utils';
import {
    cardName,
    feverName,
    feverOf,
    roleName,
    shortRoleName,
} from '../lib/names';
import { isBotPlaying, isTimed, waitedSeat } from '../lib/room-match';
import { FEVERS } from '../types';
import type { Match, Seat, Table, WorldMap } from '../types';
import { EventShape, FeverShape, feverColor } from './fever';
import { Pawn } from './pawn';
import { RoleSymbol } from './role-symbol';
import { useArrowKeys } from './use-arrow-keys';

/** Everyone in turn order, starting with the person. A press opens the hands and the roles. */
export function Seats({
    match,
    map,
    seconds = null,
    onOpen,
}: Pick<Table, 'match' | 'map'> & {
    /** The seconds left of the clock that runs. Null without one. */
    seconds?: number | null;
    onOpen: (seat: number) => void;
}) {
    const keys = useArrowKeys<HTMLElement>();
    const { seats, seat: own, status } = match;
    const order = seats.map((_, index) => (own + index) % seats.length);

    return (
        <section
            aria-label={t('Players')}
            {...keys}
            className="grid auto-cols-fr grid-flow-col gap-[3px] @max-[21.25rem]/table:grid-flow-row @max-[21.25rem]/table:auto-rows-fr @max-[21.25rem]/table:grid-cols-2 four-fevers-tablet:gap-2.5 four-fevers-wide:gap-4 four-fevers-board:auto-cols-auto four-fevers-board:grid-flow-row four-fevers-board:grid-cols-2 four-fevers-board:gap-2.5"
        >
            {order.map((seat) => (
                <SeatButton
                    key={seat}
                    match={match}
                    map={map}
                    seat={seat}
                    isActing={
                        status === 'playing' && seat === waitedSeat(match)
                    }
                    seconds={isTimed(match, seat) ? seconds : null}
                    onOpen={() => onOpen(seat)}
                />
            ))}
        </section>
    );
}

function SeatButton({
    match,
    map,
    seat,
    isActing,
    seconds,
    onOpen,
}: Pick<Table, 'match' | 'map'> & {
    seat: number;
    isActing: boolean;
    seconds: number | null;
    onOpen: () => void;
}) {
    const holder = match.seats[seat];
    const isByBot = isBotPlaying(match, seat);
    const name = displayName(holder);
    const counts = cardCounts(holder, match, map);

    return (
        <button
            type="button"
            data-lamp={`seat-${seat}`}
            aria-current={isActing || undefined}
            aria-label={t(':name, :role, in :city. Cards: :cards', {
                name: isByBot ? `${name} (${t('Bot is playing')})` : name,
                role: roleName(holder.role),
                city: cardName(holder.cityId, map),
                cards: [
                    ...FEVERS.map(
                        (fever) => `${counts[fever]} ${feverName(fever)}`,
                    ),
                    tc(':count event|:count events', counts.event),
                ].join(', '),
            })}
            onClick={onOpen}
            className={cn(
                // Two and two in the column, where the last of an odd number is as wide as both.
                'four-fevers-board:last:odd:col-span-2',
                'relative grid min-h-11 min-w-0 cursor-pointer grid-cols-[minmax(0,1fr)] content-center rounded-piece bg-felt px-0.5 text-start text-on-felt shadow-rest outline-none hover:bg-[color-mix(in_srgb,var(--color-felt),white_10%)] focus-visible:z-1 focus-visible:focus-table forced-colors:border four-fevers-tablet:min-h-16 four-fevers-tablet:px-1.5 four-fevers-wide:min-h-16 four-fevers-wide:px-2',
                // Its outer line reaches over the gap to the next seat on a phone.
                isActing &&
                    'z-1 shadow-[0_0_0_1px_var(--color-key),0_0_0_3px_var(--color-brass)] forced-colors:border-4 forced-colors:border-double four-fevers-tablet:shadow-[0_0_0_1px_var(--color-key),0_0_0_4px_var(--color-brass),0_0_0_5px_var(--color-key)] four-fevers-wide:shadow-[0_0_0_1px_var(--color-key),0_0_0_4px_var(--color-brass),0_0_0_5px_var(--color-key)]',
            )}
        >
            <span className="flex min-w-0 items-center gap-0.5 four-fevers-tablet:gap-1.5 four-fevers-wide:gap-1.5">
                <Pawn
                    seat={seat}
                    data-flat={isByBot || undefined}
                    className={cn(
                        'size-2.5 four-fevers-tablet:size-3.5 four-fevers-wide:size-3.5',
                        isByBot && 'origin-bottom scale-y-45',
                    )}
                />
                {isByBot && (
                    <Bot
                        className="size-3 shrink-0 four-fevers-tablet:size-4 four-fevers-wide:size-4"
                        aria-hidden
                    />
                )}
                {/* On a phone the role says more than the name, which the status line has. */}
                <span className="truncate text-count/4 font-semibold four-fevers-tablet:hidden four-fevers-wide:hidden">
                    {shortRoleName(holder.role)}
                </span>
                <span className="hidden truncate text-label/5 font-semibold four-fevers-tablet:inline four-fevers-wide:inline four-fevers-wide:text-small/5">
                    {name}
                </span>
                <RoleSymbol
                    role={holder.role}
                    className="ms-auto hidden size-3.5 four-fevers-tablet:block four-fevers-wide:block"
                />
                {/* The label of the button hides it from screen readers, which have it in the status line. */}
                {seconds !== null && (
                    <span className="ms-auto shrink-0 text-count/4 font-semibold tabular-nums four-fevers-tablet:ms-0 four-fevers-tablet:text-small/5 four-fevers-wide:ms-0 four-fevers-wide:text-small/5">
                        {timeLabel(seconds)}
                    </span>
                )}
            </span>
            <span className="hidden truncate text-small/4 four-fevers-tablet:block four-fevers-wide:block">
                {roleName(holder.role)}
            </span>
            <span className="flex justify-between text-count/4 font-semibold four-fevers-tablet:max-w-44 four-fevers-tablet:text-small/4.5 four-fevers-tablet:font-semibold four-fevers-wide:max-w-44 four-fevers-wide:text-small/4.5 four-fevers-wide:font-semibold">
                {FEVERS.map((fever) => (
                    <Count key={fever} count={counts[fever]}>
                        <FeverShape
                            fever={fever}
                            className="size-2 forced-colors:text-[CanvasText]! four-fevers-side:size-1.75 four-fevers-tablet:size-3 four-fevers-wide:size-3"
                            style={
                                counts[fever] > 0
                                    ? { color: feverColor(fever) }
                                    : undefined
                            }
                        />
                    </Count>
                ))}
                <Count count={counts.event}>
                    <EventShape className="size-2 four-fevers-side:size-1.75 four-fevers-tablet:size-3 four-fevers-wide:size-3" />
                </Count>
            </span>
        </button>
    );
}

function Count({ count, children }: { count: number; children: ReactNode }) {
    return (
        <span
            className={cn(
                'flex items-center four-fevers-tablet:gap-1 four-fevers-wide:gap-1',
                count === 0 && 'text-on-felt-soft',
            )}
        >
            {children}
            {count}
        </span>
    );
}

function displayName({ name, botLevel }: Seat): string {
    return botLevel === null ? name : t(':name (bot)', { name });
}

/** Of the cards that everyone may see: the hand, and the event on the role card. */
function cardCounts(
    { cards, storedEvent }: Seat,
    match: Match,
    map: WorldMap,
): Record<(typeof FEVERS)[number] | 'event', number> {
    const kinds = cards.map((card) => feverOf(card, match, map));
    const countOf = (kind: (typeof kinds)[number]) =>
        kinds.filter((one) => one === kind).length;

    return {
        ember: countOf('ember'),
        glass: countOf('glass'),
        moss: countOf('moss'),
        static: countOf('static'),
        event: countOf(null) + (storedEvent === null ? 0 : 1),
    };
}
