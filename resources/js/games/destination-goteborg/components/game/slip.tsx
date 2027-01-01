import { ChevronDown, X } from 'lucide-react';
import type { ReactNode, Ref } from 'react';
import type { Moves } from '@/components/game/controls';
import { FIELD } from '@/components/table/sheet-field';
import { TactileButton } from '@/components/table/tactile-button';
import {
    endsLabel,
    findKeepTripsAction,
    isSamePayment,
    minimumTrips,
    paymentLabel,
    routeFacts,
    unavailableReason,
} from '@/lib/game';
import type { Payment } from '@/lib/game';
import { t, tc } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import type {
    GameData,
    GameMap,
    Route,
    Rules,
    VehicleType,
} from '@/types/game';

/** The page moves the focus here when something is picked. */
export const SLIP_HEADING_ID = 'slip-heading';

/** The colours of what lies on the slip. It is the same slip in both appearances, so they do not follow the theme. */
const SLIP_COLOURS =
    'text-key [--color-ink:var(--color-key)] [--color-ink-soft:var(--color-game-muted)] [--color-line:var(--color-key)] [--color-sheet-soft:var(--color-game-tint)] [--focus-gap:var(--color-card-stock)] [--guide-pointer:var(--color-game-blue)]';

/** The one paper on which a message, a slip or both lie, the message on top. Scrolls where it has no room. */
export function SlipPaper({
    ref,
    about,
    message,
    children,
}: {
    ref?: Ref<HTMLDivElement>;
    /** What the slip is about. Another value is another slip. */
    about?: string | null;
    message: ReactNode;
    children: ReactNode;
}) {
    return (
        <div
            ref={ref}
            data-slip={about ?? ''}
            className={cn(
                'flex min-h-0 flex-col overflow-y-auto rounded-sheet bg-card-stock text-small shadow-above [--slip-x:8px] [--slip-y:8px] table-side:leading-tight',
                'table-tablet-low:[--slip-x:16px] table-tablet-low:[--slip-y:12px] table-tablet:[--slip-x:16px] table-tablet:[--slip-y:12px] table-wide:[--slip-x:16px] table-wide:[--slip-y:12px]',
                SLIP_COLOURS,
            )}
        >
            {message}
            {children && (
                <section
                    data-lamp="slip"
                    aria-labelledby={SLIP_HEADING_ID}
                    className="flex flex-col gap-2 px-(--slip-x) py-(--slip-y) table-side:gap-1"
                >
                    {children}
                </section>
            )}
        </div>
    );
}

/** What a picked route costs and gives, and the button that claims it. */
export function RouteSlip({
    route,
    game,
    map,
    rules,
    moves,
    payments,
    payment,
    onChoose,
    onClose,
}: {
    route: Route;
    game: GameData;
    map: GameMap;
    rules: Rules;
    moves: Moves;
    payments: Payment[];
    /** The chosen one. None when the route cannot be claimed now. */
    payment: Payment | undefined;
    onChoose: (payment: Payment) => void;
    onClose: () => void;
}) {
    return (
        <>
            <SlipTop
                title={endsLabel(route, map)}
                isSending={moves.pending !== null}
                onClose={onClose}
            >
                {routeFacts(route, rules)}
            </SlipTop>
            {route.parallel !== null && (
                <p>
                    {game.view.seats.length <= rules.closedParallelSeats
                        ? t('Two parallel routes. Only one can be claimed.')
                        : t('Two parallel routes. You may claim only one.')}
                </p>
            )}
            {payment === undefined ? (
                <p>{unavailableReason(route, game, rules)}</p>
            ) : (
                <SlipAction
                    className={
                        // The narrow column has no room for the field beside the button.
                        payments.length > 1
                            ? 'table-wide:flex-col table-wide:items-stretch table-wide:min-[1435px]:flex-row table-wide:min-[1435px]:items-center table-board:flex-col table-board:items-stretch table-column:flex-col table-column:items-stretch'
                            : undefined
                    }
                >
                    {payments.length === 1 ? (
                        <p className="min-w-0 flex-1">
                            {t('Pay with :payment', {
                                payment: paymentLabel(payment, route.length),
                            })}
                        </p>
                    ) : (
                        <div className="relative flex min-w-29 flex-1 shrink-0">
                            <select
                                aria-label={t('Pay with')}
                                value={paymentKey(payment)}
                                aria-disabled={
                                    moves.pending !== null || undefined
                                }
                                onChange={({ target }) => {
                                    const next = payments.find(
                                        (one) =>
                                            paymentKey(one) === target.value,
                                    );

                                    if (
                                        next !== undefined &&
                                        moves.pending === null
                                    ) {
                                        onChoose(next);
                                    }
                                }}
                                className={cn(
                                    FIELD,
                                    // Safari gives the field of the system no height.
                                    'cursor-pointer appearance-none ps-2 pe-7 table-tablet:ps-3 table-wide:ps-3',
                                )}
                            >
                                {payments.map((one) => (
                                    <option
                                        key={paymentKey(one)}
                                        value={paymentKey(one)}
                                    >
                                        {paymentLabel(one, route.length)}
                                    </option>
                                ))}
                            </select>
                            {/* On a phone on its side the field is too narrow for its text, which cannot take two lines. */}
                            <span
                                data-payment=""
                                aria-hidden="true"
                                className="pointer-events-none absolute inset-y-px start-2 end-7 hidden items-center bg-card-stock text-body leading-tight table-side:flex"
                            >
                                {paymentLabel(payment, route.length)}
                            </span>
                            <ChevronDown
                                aria-hidden
                                className="pointer-events-none absolute end-2 top-1/2 size-4 -translate-y-1/2"
                            />
                        </div>
                    )}
                    <MoveButton action={payment.action} moves={moves}>
                        {t('Claim the route')}
                    </MoveButton>
                </SlipAction>
            )}
        </>
    );
}

/** The question before drawing trips, because it takes the whole turn and one trip must be kept. */
export function DrawTripsSlip({
    game,
    moves,
    onClose,
}: {
    game: GameData;
    moves: Moves;
    onClose: () => void;
}) {
    return (
        <>
            <SlipTop
                title={t('Draw trips')}
                isSending={moves.pending !== null}
                onClose={onClose}
            >
                {t('Uses your whole turn')}
            </SlipTop>
            <p>
                {t(
                    'You must keep at least one trip. Missed trips take points away.',
                )}
            </p>
            <SlipAction>
                <MoveButton
                    action={game.legalActions.findIndex(
                        ({ kind }) => kind === 'draw_trips',
                    )}
                    moves={moves}
                    className="flex-1"
                >
                    {t('Draw trips')}
                </MoveButton>
            </SlipAction>
        </>
    );
}

/** Confirms the ticked trips. Where there is no room for tickets on the table, they are rows on this slip. */
export function KeepTripsSlip({
    game: { view, legalActions },
    selectedTripIds,
    moves,
    isTight = false,
    children,
}: {
    game: GameData;
    selectedTripIds: string[];
    moves: Moves;
    /** Large text in a window of `wide` or `wide-low`: the text scrolls with the rows. */
    isTight?: boolean;
    /** The rows. */
    children?: ReactNode;
}) {
    const action = findKeepTripsAction(legalActions, selectedTripIds);
    // The guide allows only the trips it asks for.
    const isEnough =
        action !== -1 &&
        (moves.guide === undefined || action === moves.guide.expected);
    const least = minimumTrips(legalActions);

    return (
        <>
            {/* The status line says it to those who see. */}
            <h2 id={SLIP_HEADING_ID} tabIndex={-1} className="sr-only">
                {view.phase === 'starting_trips'
                    ? t('Choose your trips')
                    : t('Choose trips to keep')}
            </h2>
            {children}
            {/* On a phone on its side, and with large text under the seats of a low window, the text scrolls with the rows, to leave them room. */}
            <SlipAction
                className={cn(
                    'table-side:contents',
                    children && 'table-column:[@media(height<45rem)]:contents',
                    isTight && 'contents',
                )}
            >
                <p className="min-w-0 flex-1 leading-tight">
                    {!isEnough && (
                        <>
                            <strong>
                                {moves.guide?.hint ??
                                    t('Choose at least :count', {
                                        count: least,
                                    })}
                            </strong>{' '}
                        </>
                    )}
                    {t(
                        'Completed trips add points. Missed trips take the same points away.',
                    )}
                </p>
                <div
                    className={cn(
                        'table-side:sticky table-side:bottom-0 table-side:-mb-2 table-side:grid table-side:bg-card-stock table-side:pb-2',
                        children &&
                            'table-column:[@media(height<45rem)]:sticky table-column:[@media(height<45rem)]:bottom-0 table-column:[@media(height<45rem)]:-mb-(--slip-y) table-column:[@media(height<45rem)]:grid table-column:[@media(height<45rem)]:bg-card-stock table-column:[@media(height<45rem)]:pb-(--slip-y)',
                        isTight &&
                            'sticky bottom-0 -mb-(--slip-y) grid bg-card-stock pb-(--slip-y)',
                    )}
                >
                    <MoveButton
                        action={isEnough ? action : null}
                        moves={moves}
                        className="table-tablet:px-4 table-wide:px-3"
                    >
                        {tc(
                            'Keep :count trip|Keep :count trips',
                            Math.max(selectedTripIds.length, least),
                        )}
                    </MoveButton>
                </div>
            </SlipAction>
        </>
    );
}

export function PassSlip({ moves }: { moves: Moves }) {
    return (
        <>
            <h2 id={SLIP_HEADING_ID} tabIndex={-1} className="sr-only">
                {t('Pass')}
            </h2>
            <SlipAction>
                <p className="min-w-0 flex-1">
                    {t(
                        'There are no cards or trips to draw, and you cannot pay for any route.',
                    )}
                </p>
                <MoveButton action={0} moves={moves}>
                    {t('Pass')}
                </MoveButton>
            </SlipAction>
        </>
    );
}

/** The name, one line of facts, and the cross that lets go. */
function SlipTop({
    title,
    isSending,
    onClose,
    children,
}: {
    title: string;
    isSending: boolean;
    onClose: () => void;
    children: string;
}) {
    return (
        <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
                <h2
                    id={SLIP_HEADING_ID}
                    tabIndex={-1}
                    className="rounded-sheet text-label outline-none focus-visible:focus-table table-tablet-low:text-body table-tablet-low:font-semibold table-tablet:text-body table-tablet:font-semibold table-wide:text-body table-wide:font-semibold"
                >
                    {title}
                </h2>
                <p>{children}</p>
            </div>
            <TactileButton
                variant="white"
                aria-label={t('Close')}
                data-close=""
                isDisabled={isSending}
                onClick={onClose}
                className="size-11 min-h-11 shrink-0 p-0"
            >
                <X className="size-5" aria-hidden />
            </TactileButton>
        </div>
    );
}

/** Stays at the bottom while the rest of the paper scrolls. */
function SlipAction({
    className,
    children,
}: {
    className?: string;
    children: ReactNode;
}) {
    return (
        <div
            className={cn(
                'sticky bottom-0 -mb-(--slip-y) flex items-center gap-2 bg-card-stock pb-(--slip-y)',
                className,
            )}
        >
            {children}
        </div>
    );
}

function MoveButton({
    action,
    moves,
    className,
    children,
}: {
    /** The position of the action, or null while it cannot be made. */
    action: number | null;
    moves: Moves;
    className?: string;
    children: string;
}) {
    return (
        <TactileButton
            // The guide points at it.
            data-action={action ?? undefined}
            isDisabled={action === null || moves.pending !== null}
            isBusy={action !== null && moves.pending === action}
            onClick={() => moves.send(action!)}
            className={cn(
                'px-3 py-1.5 table-tablet:px-6 table-wide:px-6',
                className,
            )}
        >
            {children}
        </TactileButton>
    );
}

/** The first payment counts until another is chosen, and again when that one is no longer possible. */
export function selectedPayment(
    payments: Payment[],
    chosen: Payment | null,
): Payment | undefined {
    return (
        payments.find(
            (payment) => chosen !== null && isSamePayment(payment, chosen),
        ) ?? payments[0]
    );
}

/** The types in the hand that a payment takes. */
export function payingTypes({
    type,
    taxis,
}: Pick<Payment, 'type' | 'taxis'>): VehicleType[] {
    return [
        ...(type === null ? [] : [type]),
        ...(taxis > 0 ? ['taxi' as const] : []),
    ];
}

function paymentKey({ type, taxis }: Payment): string {
    return `${type}-${taxis}`;
}
