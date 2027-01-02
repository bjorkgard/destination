import { Link, usePage } from '@inertiajs/react';
import { Menu } from 'lucide-react';
import type { ComponentProps } from 'react';
import { LanguageMenuItem } from '@/components/language-switch';
import { PaperPanel } from '@/components/table/paper-panel';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { t, tc } from '@/lib/i18n';
import { timeLabel } from '@/lib/live';
import { lobby } from '@/routes';
import { howToPlay } from '@/routes/four-fevers';
import {
    hasPressedWait,
    isBotPlaying,
    isRoom,
    turnTitle,
    waitingTitle,
    waitsForOther,
} from '../lib/room-match';
import type { Match, Rules } from '../types';
import { Pawn } from './pawn';
import { RoleSymbol } from './role-symbol';

/** The page moves the focus here when nothing else is left to have it. */
export const STATUS_TITLE_ID = 'status-title';

/** Whose turn it is, what they do now, and the menu. */
export function StatusLine({
    match,
    rules,
    seconds = null,
    onOpenSince,
    onLeave,
    onRestart,
}: {
    match: Match;
    rules: Rules;
    /** Opens the actions of this turn and what has happened since the person's last move. */
    onOpenSince: () => void;
    /** The seconds left of the clock that runs. It shows on a seat, whose label has no room for it. */
    seconds?: number | null;
    /** Asks whether to leave. Only for whoever plays in a room. */
    onLeave?: () => void;
    /** Only in the guide. */
    onRestart?: () => void;
}) {
    const { title, line } = statusText(match, rules);

    return (
        <PaperPanel className="flex min-w-0 items-center gap-2 ps-2 four-fevers-tablet:gap-3 four-fevers-tablet:ps-3 four-fevers-wide:gap-3 four-fevers-wide:ps-3">
            <span className="flex shrink-0 items-center gap-1.5">
                <Pawn seat={match.activeSeat} className="size-5" />
                {/* On a phone the title needs the room. */}
                <RoleSymbol
                    role={match.seats[match.activeSeat].role}
                    className="hidden four-fevers-tablet:block four-fevers-wide:block"
                />
            </span>
            <div className="min-w-0 flex-1">
                <h1
                    id={STATUS_TITLE_ID}
                    tabIndex={-1}
                    className="truncate rounded-sheet text-label/5 font-semibold outline-none focus-visible:focus-table @max-[21.25rem]/table:whitespace-normal four-fevers-side:text-small/3.75 four-fevers-side:font-semibold four-fevers-side:whitespace-normal"
                >
                    {title}
                </h1>
                <p className="truncate text-small/5 text-ink-soft @max-[21.25rem]/table:whitespace-normal four-fevers-side:text-count/3 four-fevers-side:font-normal four-fevers-side:whitespace-normal">
                    {line}
                </p>
                {seconds !== null && (
                    <span role="timer" className="sr-only">
                        {`${t('Time left')} ${timeLabel(seconds)}`}
                    </span>
                )}
            </div>
            <TableMenu
                isRoomPlaying={isRoom(match) && match.status === 'playing'}
                onOpenSince={onOpenSince}
                onLeave={onLeave}
                onRestart={onRestart}
            />
        </PaperPanel>
    );
}

export function statusText(
    match: Match,
    rules: Rules,
): { title: string; line: string } {
    if (match.status === 'finished') {
        return {
            title: t('The match is over'),
            line: match.loss === null ? t('The team won') : t('The team lost'),
        };
    }

    return {
        title: turnTitle(match),
        line: stepText(match, rules),
    };
}

/** What the table waits for. A question and a hand over the limit come before the step of the turn. */
function stepText(match: Match, rules: Rules): string {
    const { question, phase, seatToAct, seats, seat } = match;
    const { cards, name } = seats[seatToAct];

    // The slip says whom it waits for meanwhile.
    if (
        match.activeSeat === seat &&
        !seats[seat].heldByBot &&
        isBotPlaying(match, seat)
    ) {
        return t('A bot finishes your turn');
    }

    if (waitsForOther(match)) {
        return waitingTitle(match);
    }

    if (hasPressedWait(match)) {
        return t('The match waits for you.');
    }

    if (question !== null) {
        return seatToAct === seat
            ? t(':name asks you', { name: seats[question.seat].name })
            : t('Waiting for :name', { name });
    }

    if (match.forecast !== null) {
        return t('Orders the infection cards');
    }

    if (cards.length > rules.handLimit) {
        return t(':count cards, the limit is :limit', {
            count: cards.length,
            limit: rules.handLimit,
        });
    }

    switch (phase) {
        case 'actions':
            return tc(
                ':count action left|:count actions left',
                match.actionsLeft,
            );
        case 'draw':
            return t('Draw :count cards', { count: rules.cardsPerDraw });
        case 'intensify':
        case 'second-epidemic':
            return t('Epidemic');
        case 'spread':
        case 'infection-card':
            return match.quietNights > 0
                ? t('No spread')
                : t('Spread to :count cities', { count: match.infectionRate });
    }
}

function TableMenu({
    isRoomPlaying,
    onOpenSince,
    onLeave,
    onRestart,
}: {
    isRoomPlaying: boolean;
    onOpenSince: () => void;
    onLeave?: () => void;
    onRestart?: () => void;
}) {
    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <button
                    type="button"
                    aria-label={t('Menu')}
                    className="-my-px grid size-11 shrink-0 cursor-pointer place-items-center self-center rounded-sheet text-ink outline-none hover:bg-sheet-soft focus-visible:focus-table data-[state=open]:bg-sheet-soft"
                >
                    <Menu className="size-6" aria-hidden />
                </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" collisionPadding={8}>
                <DropdownMenuItem onSelect={onOpenSince}>
                    {t('This turn')}
                </DropdownMenuItem>
                {onLeave && (
                    <DropdownMenuItem onSelect={onLeave}>
                        {t('Leave the match')}
                    </DropdownMenuItem>
                )}
                {onRestart ? (
                    <DropdownMenuItem onSelect={onRestart}>
                        {t('Start again')}
                    </DropdownMenuItem>
                ) : (
                    <DropdownMenuItem asChild>
                        <HowToPlayLink isRoomPlaying={isRoomPlaying} />
                    </DropdownMenuItem>
                )}
                <LanguageMenuItem />
                <DropdownMenuItem asChild>
                    <Link href={lobby()}>{t('Lobby')}</Link>
                </DropdownMenuItem>
            </DropdownMenuContent>
        </DropdownMenu>
    );
}

/** With the way back to this match. Nothing in its address tells a room, where the others do not wait, so the link does. */
function HowToPlayLink({
    isRoomPlaying,
    ...props
}: { isRoomPlaying: boolean } & Omit<ComponentProps<typeof Link>, 'href'>) {
    const { url } = usePage();

    return (
        <Link
            href={howToPlay({
                query: { from: url, room: isRoomPlaying ? 1 : undefined },
            })}
            {...props}
        >
            {t('How to play')}
        </Link>
    );
}
