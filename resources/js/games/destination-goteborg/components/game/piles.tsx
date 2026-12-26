import { useState } from 'react';
import type { ReactNode } from 'react';
import { toast } from 'sonner';
import type { Moves } from '@/components/game/controls';
import { CardPlace, PlayingCard } from '@/components/table/playing-card';
import { TactileButton } from '@/components/table/tactile-button';
import { isWaiting } from '@/lib/game';
import { t, tc } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import type { GameData } from '@/types/game';
import { isFullLayout, isSmallLayout } from '../../lib/table-layout';
import type { TableLayout } from '../../lib/table-layout';
import { moveFocus } from './arrow-focus';
import { cardPrint } from './card-art';
import { CardBack } from './card-back';
import { ROUTES_BUTTON_ID } from './routes-sheet';
import { Shade } from './shade';

export const PILES_ID = 'piles';

const ROW_LENGTH = 5;

/** The columns, by sections 3 to 5 of the game's table-design.md. */
const COLUMNS: Record<TableLayout, string> = {
    wide: 'grid-cols-[repeat(3,96px)] gap-x-1 gap-y-[3px] min-[1435px]:grid-cols-[repeat(4,96px)] min-[1435px]:gap-[10px]',
    'wide-low': 'grid-cols-[repeat(3,64px)] gap-1',
    tablet: 'grid-cols-[repeat(7,minmax(0,93px))] justify-center gap-3',
    'tablet-low': 'grid-cols-[repeat(auto-fit,44px)] justify-center gap-1.5',
    phone: 'grid-cols-[repeat(auto-fit,44px)] justify-center gap-1.5',
    // The open cards first, and the decks under them.
    side: 'grid-cols-[repeat(5,44px)] gap-1.5',
};

/** The two decks and the open cards. One stop for Tab, and the arrow keys go on from card to card. */
export function Piles({
    game,
    moves,
    layout,
    isDrawingTrips,
    isShaded,
    onPickTrips,
    onOpenRoutes,
}: {
    game: GameData;
    moves: Moves;
    layout: TableLayout;
    /** The trips deck is picked. */
    isDrawingTrips: boolean;
    /** The lamp is down on a choice. */
    isShaded: boolean;
    onPickTrips: () => void;
    onOpenRoutes: () => void;
}) {
    const { view, legalActions } = game;
    const isWatching = isWaiting(game);
    const isSecondCard = view.phase === 'choose_second_card' && !isWatching;
    const isCompact = !isFullLayout(layout);
    const hasSquares = isSmallLayout(layout);
    const blindAction = legalActions.findIndex(
        ({ kind }) => kind === 'draw_blind',
    );
    const tripsAction = legalActions.findIndex(
        ({ kind }) => kind === 'draw_trips',
    );
    const faceUpActions = view.faceUp.map((_, place) =>
        legalActions.findIndex(
            (action) =>
                action.kind === 'draw_face_up' && action.index === place,
        ),
    );
    const hasCards = view.deckCount + view.discardCount > 0;
    const [focused, setFocused] = useState<string | null>(null);
    const tabStop = tabStopOf(
        [
            ...(hasCards
                ? [{ name: 'cards', isAllowed: blindAction !== -1 }]
                : []),
            ...(view.tripDeckCount > 0
                ? [{ name: 'trips', isAllowed: tripsAction !== -1 }]
                : []),
            ...faceUpActions.map((action, place) => ({
                name: String(place),
                isAllowed: action !== -1,
            })),
        ],
        focused,
    );
    const placeClass = cn('w-full', hasSquares && 'aspect-square');

    /** Why a card cannot be taken now, or null when it can. */
    function reasonAgainst(action: number): string | null {
        if (action !== -1) {
            return moves.pending === null ? null : t('Sending your move…');
        }

        return isWatching ? t('Not your turn') : t('Not after a card');
    }

    /** What every pile and open card shares. */
    function pile(
        name: string,
        action: number,
        onClick = () => moves.send(action),
    ) {
        const reason = reasonAgainst(action);

        return {
            // On the control itself, because the guide points at it.
            'data-action': action === -1 ? undefined : action,
            // A card that another player draws leaves from here.
            'data-pile': name,
            isCompact,
            isShaded,
            isSelected: action !== -1 && moves.pending === action,
            tabIndex: name === tabStop ? 0 : -1,
            onFocus: () => setFocused(name),
            className: placeClass,
            ...(reason === null
                ? { isPlayable: true as const, onClick }
                : { isPlayable: false as const, reason }),
        };
    }

    /** The card takes no press when it cannot be taken, so its place says why. A second press while a move is sent says nothing. */
    function explain(action: number) {
        const reason = reasonAgainst(action);

        return reason === null || moves.pending !== null
            ? undefined
            : () => toast(reason, { id: 'pile' });
    }

    const tripsPile = pile('trips', tripsAction, onPickTrips);

    return (
        <section
            id={PILES_ID}
            aria-labelledby="piles-heading"
            data-lamp="piles"
        >
            <h2 id="piles-heading" className="sr-only">
                {isSecondCard ? t('Draw one more card') : t('Draw cards')}
            </h2>
            <div
                className={cn(
                    // The guide's mark lies over the neighbours, and what the keyboard is on lies over the slip.
                    'grid items-start [&_div:has(>:focus-visible)]:z-2 [&_div:has(>[data-guide-pointer])]:z-1',
                    COLUMNS[layout],
                )}
            >
                <div
                    className="contents"
                    onKeyDown={(event) => moveFocus(event, event.currentTarget)}
                >
                    {hasCards ? (
                        <Deck
                            layout={layout}
                            isShaded={isShaded}
                            onClick={explain(blindAction)}
                        >
                            <PlayingCard
                                {...pile('cards', blindAction)}
                                isFaceDown
                                back={
                                    <CardBack
                                        kind="cards"
                                        count={
                                            view.deckCount || view.discardCount
                                        }
                                        isShuffled={view.deckCount === 0}
                                        isCompact={isCompact}
                                    />
                                }
                                aria-label={`${t('Draw from deck')}. ${
                                    view.deckCount > 0
                                        ? tc(
                                              ':count card left|:count cards left',
                                              view.deckCount,
                                          )
                                        : tc(
                                              'Shuffles :count used card|Shuffles :count used cards',
                                              view.discardCount,
                                          )
                                }`}
                            />
                        </Deck>
                    ) : (
                        <EmptyPlace
                            isCompact={isCompact}
                            className={placeClass}
                        >
                            {t('No cards left')}
                        </EmptyPlace>
                    )}
                    {view.tripDeckCount > 0 ? (
                        <Deck
                            layout={layout}
                            isShaded={isShaded && !isDrawingTrips}
                            data-lamp="trips-deck"
                            onClick={explain(tripsAction)}
                        >
                            <PlayingCard
                                {...tripsPile}
                                isSelected={
                                    tripsPile.isSelected || isDrawingTrips
                                }
                                isFaceDown
                                back={
                                    <CardBack
                                        kind="trips"
                                        count={view.tripDeckCount}
                                        isCompact={isCompact}
                                    />
                                }
                                aria-label={[
                                    t('Draw trips'),
                                    tc(
                                        ':count trip|:count trips',
                                        view.tripDeckCount,
                                    ),
                                    ...(tripsAction === -1
                                        ? []
                                        : [t('Uses your whole turn')]),
                                ].join('. ')}
                            />
                        </Deck>
                    ) : (
                        <EmptyPlace
                            isCompact={isCompact}
                            className={placeClass}
                        >
                            {t('No trips left')}
                        </EmptyPlace>
                    )}
                    {view.faceUp.map((type, place) => (
                        <div
                            key={place}
                            onClick={explain(faceUpActions[place])}
                            className="grid table-side:row-start-1"
                        >
                            <PlayingCard
                                {...cardPrint(type)}
                                {...pile(String(place), faceUpActions[place])}
                                note={
                                    type !== 'taxi'
                                        ? undefined
                                        : isSecondCard
                                          ? t('1st card only')
                                          : t('Whole turn')
                                }
                            />
                        </div>
                    ))}
                    {Array.from(
                        { length: ROW_LENGTH - view.faceUp.length },
                        (_, place) => (
                            <EmptyPlace
                                key={`empty-${place}`}
                                isCompact={isCompact}
                                className={cn(
                                    placeClass,
                                    'table-side:row-start-1',
                                )}
                            />
                        ),
                    )}
                </div>
                {layout === 'wide' && (
                    <div className="relative col-span-2 grid min-[1435px]:col-span-1">
                        <TactileButton
                            id={ROUTES_BUTTON_ID}
                            variant="white"
                            onClick={onOpenRoutes}
                            className="px-2"
                        >
                            {t('Routes')}
                        </TactileButton>
                        <Shade isShaded={isShaded} className="rounded-enamel" />
                    </div>
                )}
            </div>
        </section>
    );
}

/**
 * The pile or open card that Tab reaches: the one that last had the focus, or else the first. One that cannot be taken
 * only counts while none can.
 */
export function tabStopOf(
    piles: { name: string; isAllowed: boolean }[],
    focused: string | null,
): string | undefined {
    const allowed = piles.filter(({ isAllowed }) => isAllowed);
    const stops = allowed.length > 0 ? allowed : piles;

    return (stops.find(({ name }) => name === focused) ?? stops[0])?.name;
}

/** The top card, over the edge of those under it. */
function Deck({
    layout,
    isShaded,
    children,
    ...props
}: {
    layout: TableLayout;
    isShaded: boolean;
    onClick: (() => void) | undefined;
    'data-lamp'?: string;
    children: ReactNode;
}) {
    return (
        <div
            {...props}
            className={cn('relative grid', layout === 'side' && 'row-start-2')}
        >
            <span className="absolute inset-0 translate-0.75 rounded-card bg-card-stock shadow-rest">
                <Shade isShaded={isShaded} className="rounded-card" />
            </span>
            {children}
        </div>
    );
}

function EmptyPlace({
    isCompact,
    className,
    children,
}: {
    isCompact: boolean;
    className: string;
    children?: string;
}) {
    return (
        <CardPlace
            isCompact={isCompact}
            className={cn('p-0.5 text-xs text-ink', className)}
        >
            {children}
        </CardPlace>
    );
}
