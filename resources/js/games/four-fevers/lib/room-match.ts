import { t } from '@/lib/i18n';
import type { Clock, Match, MatchEvent, Table } from '../types';
import { cardName, listed } from './names';

export function isRoom(match: Match): boolean {
    return match.channel !== undefined;
}

/** The one that the table waits for: whoever has pressed "Wait" goes before the one whose turn it is. */
export function waitedSeat({ clock, seatToAct }: Match): number {
    return clock?.seat ?? seatToAct;
}

/** Whether the match waits for something else than the turn of someone, from another person. */
export function waitsForOther({ clock, seat }: Match): boolean {
    return (
        clock != null &&
        clock.seat !== seat &&
        ['answer', 'forecast', 'discard', 'event'].includes(clock.kind)
    );
}

/** Whether the clock is that of the seat. At a pause it is for everyone who can press "Wait". */
export function isTimed({ clock, holders = [] }: Match, seat: number): boolean {
    return clock?.kind === 'pause'
        ? holders.includes(seat)
        : clock?.seat === seat;
}

/** Whether it is the person's own time that runs out. Not at a pause where they have said "Do not play". */
export function hasOwnTime(match: Match): boolean {
    return (
        isTimed(match, match.seat) &&
        !(match.hasPassed && match.clock?.kind === 'pause')
    );
}

/** Whether the person has pressed "Wait". */
export function hasPressedWait({ clock, seat }: Match): boolean {
    return clock?.kind === 'event' && clock.seat === seat;
}

/** Whether a bot keeps the seat of a person, or finishes a turn for them. */
export function isBotPlaying(match: Match, seat: number): boolean {
    return match.seats[seat].heldByBot === true || match.botTurn === seat;
}

export function turnTitle(match: Match): string {
    const { status, activeSeat, seat, seats } = match;

    if (status === 'finished') {
        return t('The match is over');
    }

    if (activeSeat === seat) {
        return t('Your turn');
    }

    const { name, botLevel } = seats[activeSeat];

    return botLevel !== null || isBotPlaying(match, activeSeat)
        ? t(":name's turn (bot)", { name })
        : t(":name's turn", { name });
}

/** What the match waits for from another person. Call it only when `waitsForOther` is true. */
export function waitingTitle(match: Match): string {
    const { name } = match.seats[waitedSeat(match)];

    switch (match.clock?.kind) {
        case 'forecast':
            return t(':name orders the infection cards', { name });
        case 'discard':
            return t('Waiting for :name to discard', { name });
        default:
            return t('Waiting for :name', { name });
    }
}

/** What to announce when a bot takes the seat of another, or they take it back. The own seat has a message. */
export function seatNews(before: Match, after: Match): string[] {
    return after.seats.flatMap(({ name, heldByBot }, seat) =>
        seat === after.seat || heldByBot === before.seats[seat].heldByBot
            ? []
            : [
                  heldByBot
                      ? t('A bot now plays for :name.', { name })
                      : t(':name is back.', { name }),
              ],
    );
}

/**
 * What the page says when the person's own time ran out. Null when it did not, when the table shows it, or when their own
 * move was the one that counted.
 */
export function timeNote(
    before: Match,
    after: Match,
    events: MatchEvent[],
    { map }: Pick<Table, 'map'>,
): string | null {
    const hasMoved = (after.actedVersion ?? 0) >= before.version;

    // A turn can also run out after a move that counted.
    if (
        after.missedTurns === 1 &&
        before.missedTurns !== 1 &&
        (!hasMoved || after.botTurn === after.seat)
    ) {
        return missedTurnText();
    }

    if (
        hasMoved ||
        !isTimed(before, before.seat) ||
        !isTimeUp(before.clock, after)
    ) {
        return null;
    }

    if (before.clock?.kind === 'forecast') {
        return t('Time is up. The infection cards lie as they did before.');
    }

    const cards = events.flatMap((event) =>
        event.type === 'card_discarded' && event.data.seat === before.seat
            ? [cardName(event.data.card, map)]
            : [],
    );

    return before.clock?.kind === 'discard' && cards.length > 0
        ? t('Time is up. The game discarded :cards.', { cards: listed(cards) })
        : null;
}

export function missedTurnText(): string {
    return t(
        'Time is up. A bot finishes your turn. If you miss the next one too, a bot keeps your seat.',
    );
}

function isTimeUp(
    clock: Clock | null | undefined,
    { serverTime }: Match,
): boolean {
    return (
        clock?.endsAt != null &&
        serverTime !== undefined &&
        Date.parse(serverTime) >= Date.parse(clock.endsAt)
    );
}
