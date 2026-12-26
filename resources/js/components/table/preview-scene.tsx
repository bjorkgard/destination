import { CarTaxiFront, Bike, CircleAlert, Ship } from 'lucide-react';
import {
    useEffect,
    useLayoutEffect,
    useReducer,
    useRef,
    useSyncExternalStore,
} from 'react';
import type { ReactNode } from 'react';
import { PlayerMarker, typeColor } from '@/components/game/badges';
import { lampTarget } from '@/lib/lamp';
import type { LampAim } from '@/lib/lamp';
import { glow } from '@/lib/motion';
import { cn } from '@/lib/utils';
import type { VehicleType } from '@/types/game';
import { Piece } from './piece';
import { CardPlace, PlayingCard } from './playing-card';
import { PreviewButton } from './preview-button';
import { TableSurface } from './table-surface';
import { TactileButton } from './tactile-button';
import { Token } from './token';

type Kind = { id: VehicleType; name: string; symbol: ReactNode };

export const NAMES = ['You', 'Björn', 'Cecilia', 'David', 'Anna'];

/** Your seat. */
export const YOU = 0;

const ICON = 'size-5';

export const HAND: (Kind & { count: number })[] = [
    { id: '1', name: 'Line 1', symbol: '1', count: 1 },
    { id: '2', name: 'Line 2', symbol: '2', count: 2 },
    { id: '4', name: 'Line 4', symbol: '4', count: 3 },
    { id: '8', name: 'Line 8', symbol: '8', count: 3 },
    { id: 'ferry', name: 'Ferry', symbol: <Ship className={ICON} />, count: 1 },
    { id: 'bike', name: 'Bike', symbol: <Bike className={ICON} />, count: 1 },
    {
        id: 'taxi',
        name: 'Taxi',
        symbol: <CarTaxiFront className={ICON} />,
        count: 2,
    },
];

/** The open cards, and the cards of the hand that pay for each. Nothing pays for the last one. */
const OPEN: (Kind & { pays: VehicleType[] })[] = [
    {
        id: 'bike',
        name: 'Bike',
        symbol: <Bike className={ICON} />,
        pays: ['2', '8'],
    },
    {
        id: 'ferry',
        name: 'Ferry',
        symbol: <Ship className={ICON} />,
        pays: ['4', 'taxi'],
    },
    { id: '5', name: 'Line 5', symbol: '5', pays: [] },
];

export type Turn = {
    seat: number;
    /** The open card that is chosen, until the server has said yes. */
    picked: VehicleType | null;
    /** The move that the server has not answered, and what it is going to say. */
    sent: { refusal: string | null } | null;
    refusal: string | null;
    /** The open card that this turn ended with. */
    taken: VehicleType | null;
};

export type Step =
    | { do: 'start'; seat: number }
    | { do: 'pick'; card: VehicleType }
    | { do: 'cancel' }
    | { do: 'send'; refusal: string | null }
    | { do: 'answer' };

/** Anna's turn, which comes before yours. */
export const WAITING: Turn = {
    seat: 4,
    picked: null,
    sent: null,
    refusal: null,
    taken: null,
};

const REFUSAL = 'Not taken. Too many moves at once. Wait a moment.';

/** How long the server of this preview takes, in milliseconds. */
const ANSWER_TIME = 1000;

/** What each step makes of the turn. A step that is not allowed now changes nothing. */
export function playTurn(turn: Turn, step: Step): Turn {
    const { picked, sent } = turn;

    if (step.do === 'answer') {
        return sent === null
            ? turn
            : sent.refusal === null
              ? { ...turn, picked: null, sent: null, taken: picked }
              : { ...turn, sent: null, refusal: sent.refusal };
    }

    if (sent !== null) {
        return turn;
    }

    switch (step.do) {
        case 'start':
            return { ...WAITING, seat: step.seat };
        case 'pick':
            return whyNot(turn, step.card) !== null
                ? turn
                : {
                      ...turn,
                      picked: picked === step.card ? null : step.card,
                      refusal: null,
                  };
        case 'cancel':
            return { ...turn, picked: null, refusal: null };
        case 'send':
            return picked === null
                ? turn
                : { ...turn, sent: { refusal: step.refusal }, refusal: null };
    }
}

/** Why an open card cannot be picked now, or null. */
function whyNot({ seat, sent, taken }: Turn, card: VehicleType): string | null {
    if (seat !== YOU) {
        return 'Not your turn';
    }

    if (taken !== null) {
        return 'Your turn is over';
    }

    if (sent !== null) {
        return 'Your move is being sent';
    }

    return paysFor(card).length === 0 ? 'You cannot pay for it' : null;
}

function paysFor(card: VehicleType | null): VehicleType[] {
    return OPEN.find(({ id }) => id === card)?.pays ?? [];
}

/** The scene keeps the state, and lampTarget decides where the lamp stands. */
export function lampOver({ seat, picked, sent, taken }: Turn): LampAim | null {
    const isDeciding = seat === YOU && taken === null;

    return lampTarget<string>({
        problem: null,
        deciding: isDeciding ? 'hand' : null,
        picked: picked === null ? null : `open-${picked}`,
        lastEvent: taken === null ? null : 'hand',
        moment: null,
        actingSeats: taken === null ? [`seat-${seat}`] : [],
        isMovePending: sent !== null,
        isOver: false,
        secondsLeft: null,
        // One line at the top says all three.
        names: { status: 'status', clock: 'status', result: 'status' },
    });
}

/** Always says what the light says. */
export function turnText({ seat, taken }: Turn): string {
    if (taken !== null) {
        return `You took the ${lowerName(taken)}`;
    }

    return seat === YOU ? 'Your turn' : `${NAMES[seat]}'s turn`;
}

function lowerName(card: VehicleType): string {
    return [...OPEN, ...HAND].find(({ id }) => id === card)!.name.toLowerCase();
}

/**
 * A short turn on a whole table, made of the finished parts. Copy this file to start a new table.
 * Every new turn starts with the same cards.
 */
export function PreviewScene() {
    const [turn, play] = useReducer(playTurn, WAITING);
    const { seat, picked, sent, taken } = turn;
    const isSending = sent !== null;
    const canLetGo = picked !== null && !isSending;

    useEffect(() => {
        if (isSending) {
            const answer = setTimeout(
                () => play({ do: 'answer' }),
                ANSWER_TIME,
            );

            return () => clearTimeout(answer);
        }
    }, [isSending]);

    // On the document, because a pressed button does not take the focus in every browser.
    useEffect(() => {
        if (canLetGo) {
            const letGo = ({ key }: KeyboardEvent) => {
                if (key === 'Escape') {
                    play({ do: 'cancel' });
                }
            };

            document.addEventListener('keydown', letGo);

            return () => document.removeEventListener('keydown', letGo);
        }
    }, [canLetGo]);

    return (
        <section aria-labelledby="scene">
            <h2 id="scene" className="sr-only">
                The scene
            </h2>
            <TableSurface
                lamp={lampOver(turn)}
                // A tap on the empty table lets the choice go.
                onClick={({ target }) => {
                    if (!(target as Element).closest('button, [data-slip]')) {
                        play({ do: 'cancel' });
                    }
                }}
                className="pt-4 sm:px-6 sm:pb-8 lg:pb-16"
            >
                <div className="mx-auto flex max-w-5xl flex-col gap-4 lg:gap-10">
                    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 px-3 sm:px-0">
                        {/* Plain markup for this preview. The real status line comes with the game table. */}
                        <p
                            role="status"
                            data-lamp="status"
                            className="text-title"
                        >
                            {turnText(turn)}
                        </p>
                        <Seats acting={taken === null ? seat : null} />
                    </div>
                    <TableSurface
                        material="felt"
                        className="grid gap-x-6 gap-y-8 px-2 pt-6 pb-4 max-sm:rounded-none sm:p-6 lg:gap-y-12 lg:p-10 sm:short:grid-cols-2"
                    >
                        <div className="grid content-start gap-6 lg:gap-10">
                            <Piles
                                turn={turn}
                                onPick={(card) => play({ do: 'pick', card })}
                            />
                            <Rows turn={turn} />
                        </div>
                        <div className="grid content-start gap-4 lg:gap-8">
                            <Hand turn={turn} />
                            <Slip
                                turn={turn}
                                onCancel={() => play({ do: 'cancel' })}
                                onConfirm={() =>
                                    play({ do: 'send', refusal: null })
                                }
                            />
                        </div>
                    </TableSurface>
                </div>
            </TableSurface>
            <div
                role="group"
                aria-label="Steps of the turn"
                className="mx-auto grid max-w-5xl grid-cols-2 gap-2 px-2 py-4 sm:grid-cols-3 sm:px-6 lg:grid-cols-6 lg:px-0"
            >
                <PreviewButton
                    isDisabled={isSending}
                    onClick={() =>
                        // Around the table, past your own seat.
                        play({
                            do: 'start',
                            seat: (seat % (NAMES.length - 1)) + 1,
                        })
                    }
                >
                    Another player&apos;s turn
                </PreviewButton>
                <PreviewButton
                    isDisabled={isSending}
                    onClick={() => play({ do: 'start', seat: YOU })}
                >
                    Your turn
                </PreviewButton>
                <PreviewButton
                    isDisabled={
                        picked !== null || whyNot(turn, 'ferry') !== null
                    }
                    onClick={() => play({ do: 'pick', card: 'ferry' })}
                >
                    Pick a card
                </PreviewButton>
                <PreviewButton
                    isDisabled={!canLetGo}
                    onClick={() => play({ do: 'send', refusal: null })}
                >
                    Confirm, and it is done
                </PreviewButton>
                <PreviewButton
                    isDisabled={!canLetGo}
                    onClick={() => play({ do: 'send', refusal: REFUSAL })}
                >
                    Confirm, but refused
                </PreviewButton>
                <PreviewButton
                    isDisabled={!canLetGo}
                    onClick={() => play({ do: 'cancel' })}
                >
                    Cancel
                </PreviewButton>
            </div>
        </section>
    );
}

/** Plain markup for this preview, with the brass turn marker under the one the table waits for. The real seat is T33. */
function Seats({ acting }: { acting: number | null }) {
    return (
        <ul
            aria-label="Seats"
            className="flex grow flex-wrap justify-between gap-2 sm:max-w-md"
        >
            {NAMES.map((name, seat) => (
                <li
                    key={name}
                    data-lamp={`seat-${seat}`}
                    aria-current={seat === acting || undefined}
                    className="flex flex-col items-center gap-0.5"
                >
                    <span
                        className={cn(
                            'rounded-full p-1.5',
                            seat === acting &&
                                'bg-brass shadow-rest outline-2 -outline-offset-2 outline-key',
                        )}
                    >
                        <PlayerMarker seat={seat} className="size-8" />
                    </span>
                    <span className="rounded-sheet bg-sheet px-1.5 text-small text-ink shadow-rest">
                        {name}
                    </span>
                </li>
            ))}
        </ul>
    );
}

/** The pile, and the open cards beside it. */
function Piles({
    turn,
    onPick,
}: {
    turn: Turn;
    onPick: (card: VehicleType) => void;
}) {
    const isDown = turn.picked !== null;
    const grid = useRef<HTMLDivElement>(null);
    const hadFocus = useRef<VehicleType | null>(null);

    // The card is gone from the page, so the empty place takes the focus, if the card had it.
    useLayoutEffect(() => {
        if (turn.taken !== null && hadFocus.current === turn.taken) {
            grid.current
                ?.querySelector<HTMLElement>(
                    `[data-lamp="open-${turn.taken}"] [tabindex]`,
                )
                ?.focus();
        }

        hadFocus.current = null;
    }, [turn.taken]);

    return (
        <div
            ref={grid}
            className="mx-auto grid w-full max-w-md grid-cols-4 content-start gap-2 sm:gap-4 lg:max-w-xl lg:gap-6"
        >
            <div className="relative me-1">
                {/* The cards under the top one. */}
                {['translate-1.5', 'translate-0.75'].map((place) => (
                    <PlayingCard
                        key={place}
                        aria-hidden
                        isFaceDown
                        back={<Back />}
                        isShaded={isDown}
                        className={cn('absolute inset-x-0 top-0 w-full', place)}
                    />
                ))}
                <PlayingCard
                    aria-label="Pile"
                    isFaceDown
                    back={<Back />}
                    isPlayable={false}
                    reason="This turn takes an open card"
                    isShaded={isDown}
                    className="w-full"
                />
            </div>
            {OPEN.map((card, index) => {
                const reason = whyNot(turn, card.id);

                return (
                    // The lamp finds this, as the card itself rises and lies a little askew.
                    <div
                        key={card.id}
                        data-lamp={`open-${card.id}`}
                        onFocus={() => {
                            hadFocus.current = card.id;
                        }}
                        onBlur={(event) => {
                            if (
                                event.relatedTarget !== null ||
                                event.target.isConnected
                            ) {
                                hadFocus.current = null;
                            }
                        }}
                    >
                        {turn.taken === card.id ? (
                            <CardPlace
                                role="group"
                                tabIndex={-1}
                                aria-label={`${card.name}, taken`}
                                className="w-full outline-none"
                            >
                                Taken
                            </CardPlace>
                        ) : (
                            <PlayingCard
                                name={card.name}
                                symbol={card.symbol}
                                color={typeColor(card.id)}
                                face={<Face {...card} />}
                                isSelected={turn.picked === card.id}
                                isShaded={isDown}
                                className={cn(
                                    'w-full',
                                    ['-rotate-2', 'rotate-1', 'rotate-3'][
                                        index
                                    ],
                                )}
                                {...(reason === null
                                    ? {
                                          isPlayable: true,
                                          onClick: () => onPick(card.id),
                                      }
                                    : { isPlayable: false, reason })}
                            />
                        )}
                    </div>
                );
            })}
        </div>
    );
}

/** A row of pieces that is full, and yours, which gets its last piece with your card. Beside them your one move. */
function Rows({ turn: { seat, picked, taken } }: { turn: Turn }) {
    const isDown = picked !== null;
    const isMoveSpent = seat !== YOU || taken !== null;

    return (
        <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 lg:gap-x-10">
            <Row owner={1} laid={ROW} isShaded={isDown} />
            <Row
                owner={YOU}
                laid={taken === null ? ROW - 1 : ROW}
                isShaded={isDown}
            />
            <Token
                name="Your move"
                symbol="1"
                {...(isMoveSpent ? { isSpent: true } : { isShaded: isDown })}
            />
        </div>
    );
}

/** The places in a row. */
const ROW = 3;

function Row({
    owner,
    laid,
    isShaded,
}: {
    owner: number;
    laid: number;
    isShaded: boolean;
}) {
    return (
        <div
            role="img"
            aria-label={`${NAMES[owner]}, ${laid} of ${ROW} pieces laid`}
            className="relative flex gap-1.5"
        >
            {Array.from({ length: ROW }, (_, place) => (
                <span
                    key={place}
                    className="grid h-2.5 w-7 rounded-piece outline outline-on-felt-soft lg:h-3.5 lg:w-12"
                >
                    {place < laid && (
                        <Piece
                            seat={owner}
                            // Only your last piece is laid while you look.
                            isJustPlaced={owner === YOU && place === ROW - 1}
                            isLastMove={owner === YOU && place === ROW - 1}
                            // The name of the row and the text on the slip say it.
                            aria-hidden
                            isShaded={isShaded}
                            // An SVG in a percent of a grid row takes its own height.
                            className="w-7 lg:h-3.5 lg:w-12"
                        />
                    )}
                </span>
            ))}
            {/* The pattern is small, so the shape in the middle also says whose row it is. */}
            <Piece
                seat={owner}
                isMarker
                isShaded={isShaded}
                className="absolute top-1/2 left-1/2 size-6 -translate-1/2"
            />
        </div>
    );
}

/** Fanned where there is room, and side by side on a phone, where a whole card is as wide as a finger. */
function Hand({ turn: { picked, taken, seat } }: { turn: Turn }) {
    const isCompact = useIsCompact();
    const pays = paysFor(picked);
    const paid = paysFor(taken);
    const middle = (HAND.length - 1) / 2;
    const cards = useRef<HTMLUListElement>(null);

    // The move is done: one light, on the card that was taken.
    useEffect(() => {
        if (taken !== null) {
            glow(
                cards.current!.querySelector(
                    `[data-card="${taken}"] button > span`,
                )!,
            );
        }
    }, [taken]);

    return (
        <ul
            ref={cards}
            aria-label="Your hand"
            data-lamp="hand"
            className={cn(
                'flex justify-center',
                isCompact ? 'flex-wrap gap-1.5' : 'pb-5',
            )}
        >
            {HAND.map(({ id, name, symbol, count }, index) => {
                const isPaying = pays.includes(id);
                const place = index - middle;
                // The neighbours of a raised card move apart, so that it covers no corner.
                const before = pays.filter(
                    (paying) =>
                        HAND.findIndex((card) => card.id === paying) < index,
                ).length;

                return (
                    <li
                        key={id}
                        data-card={id}
                        className={cn(
                            'transition-transform duration-(--time-lift) ease-out has-focus-visible:z-10 has-data-glow:z-10',
                            !isCompact && 'not-first:-ms-6',
                        )}
                        style={{
                            rotate: `${place * (isCompact ? 1 : 1.5)}deg`,
                            translate: isCompact
                                ? `0 ${place ** 2 * 0.03}rem`
                                : `${(before - pays.length / 2) * 1.5}rem ${place ** 2 * 0.13}rem`,
                        }}
                    >
                        <PlayingCard
                            name={name}
                            symbol={symbol}
                            color={typeColor(id)}
                            face={
                                <Face
                                    id={id}
                                    symbol={isCompact ? null : symbol}
                                />
                            }
                            count={
                                count +
                                Number(taken === id) -
                                Number(paid.includes(id))
                            }
                            isCompact={isCompact}
                            isSelected={isPaying}
                            isShaded={picked !== null}
                            isPlayable={false}
                            reason={
                                isPaying
                                    ? 'Pays for the card'
                                    : seat === YOU
                                      ? 'Pick an open card first'
                                      : 'Not your turn'
                            }
                        />
                    </li>
                );
            })}
        </ul>
    );
}

/** Plain markup for this preview. It always lies here, so that the focus stays on its buttons and nothing below it moves. */
function Slip({
    turn: { seat, picked, sent, refusal, taken },
    onCancel,
    onConfirm,
}: {
    turn: Turn;
    onCancel: () => void;
    onConfirm: () => void;
}) {
    const cost = paysFor(picked ?? taken)
        .map(lowerName)
        .join(' and ');

    return (
        <div
            data-slip
            className={cn(
                'mx-auto flex w-full max-w-2xl flex-wrap items-center justify-end gap-x-3 gap-y-2 rounded-sheet p-3',
                picked !== null &&
                    'bg-card-stock text-key shadow-above [--focus-gap:var(--color-card-stock)]',
            )}
        >
            <p
                role="status"
                className="flex min-h-[2lh] min-w-[min(100%,18rem)] flex-1 items-center gap-2 text-body leading-snug"
            >
                {refusal !== null && (
                    <CircleAlert aria-hidden className="size-6 flex-none" />
                )}
                {refusal ??
                    (picked !== null
                        ? `Take the ${lowerName(picked)}. Pay with ${cost}.`
                        : taken !== null
                          ? `Paid with ${cost}. Your row is full.`
                          : seat === YOU
                            ? 'Pick an open card.'
                            : `Wait for ${NAMES[seat]}.`)}
            </p>
            <TactileButton
                variant="white"
                isDisabled={picked === null || sent !== null}
                onClick={onCancel}
            >
                Cancel
            </TactileButton>
            <TactileButton
                isDisabled={picked === null}
                isBusy={sent !== null}
                onClick={onConfirm}
            >
                Take the card
            </TactileButton>
        </div>
    );
}

/** A flat picture. A game brings its own art. */
export function Face({ id, symbol }: Pick<Kind, 'id' | 'symbol'>) {
    return (
        <span
            className="flex items-end justify-end p-1.5 text-title [&_svg]:size-9"
            style={{ backgroundColor: typeColor(id) }}
        >
            {symbol}
        </span>
    );
}

/** A plain card back. A game brings its own. */
export function Back() {
    return (
        <span className="grid place-items-center bg-enamel">
            <span className="aspect-square w-1/2 rotate-45 border-2 border-white" />
        </span>
    );
}

/** A phone, upright or on its side. */
const compact =
    typeof window === 'undefined'
        ? undefined
        : window.matchMedia(
              '(width < 40rem), (width < 64rem) and (height < 35rem)',
          );

function subscribe(callback: () => void) {
    compact?.addEventListener('change', callback);

    return () => compact?.removeEventListener('change', callback);
}

function useIsCompact(): boolean {
    return useSyncExternalStore(
        subscribe,
        () => compact?.matches ?? false,
        () => false,
    );
}
