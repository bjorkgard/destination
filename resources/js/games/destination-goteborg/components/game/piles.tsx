import { useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { toast } from 'sonner';
import type { Moves } from '@/components/game/controls';
import { CardPile, PLACE_FRAME } from '@/components/table/card-pile';
import { shadeTime } from '@/components/table/marks';
import { CardPlace, PlayingCard } from '@/components/table/playing-card';
import { TactileButton } from '@/components/table/tactile-button';
import { isWaiting } from '@/lib/game';
import type { Point, Size } from '@/lib/game';
import { t, tc } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import type { GameData } from '@/types/game';
import { PLACES } from '../../lib/board-places';
import {
    hasRoutesOnBoard,
    isFullLayout,
    isSmallLayout,
} from '../../lib/table-layout';
import type { TableLayout } from '../../lib/table-layout';
import { moveFocus } from './arrow-focus';
import { cardPrint } from './card-art';
import { CardBack } from './card-back';
import { ROUTES_BUTTON_ID } from './routes-sheet';
import { Shade } from './shade';

export const PILES_ID = 'piles';

const ROW_LENGTH = 5;

/** So many edges have room beside the top card of a deck. */
const MOST_EDGES = 5;

/** How many trips look like a full deck. There are 38, and some are dealt at once. */
const FULL_TRIPS = 28;

/** The columns, by sections 3 to 5 of the game's table-design.md. */
const COLUMNS: Record<TableLayout, string> = {
    // As on a phone on its side, but in a column that grows with the text.
    board: 'grid-cols-[repeat(5,2.75rem)] justify-center gap-1.5',
    column: 'grid-cols-[repeat(3,80px)] justify-center gap-x-1 gap-y-[3px]',
    wide: 'grid-cols-[repeat(3,96px)] gap-x-1 gap-y-[3px] min-[1435px]:grid-cols-[repeat(4,96px)] min-[1435px]:gap-[10px]',
    'wide-low': 'grid-cols-[repeat(3,64px)] gap-1',
    tablet: 'grid-cols-[repeat(7,minmax(0,93px))] justify-center gap-3',
    'tablet-low': 'grid-cols-[repeat(auto-fit,44px)] justify-center gap-1.5',
    phone: 'grid-cols-[repeat(auto-fit,44px)] justify-center gap-1.5',
    // The open cards first, and the decks under them.
    side: 'grid-cols-[repeat(5,44px)] gap-1.5',
};

/** The top card of a deck where that shows how thick it is: 10 px narrower than its column, so that all edges stay inside it. */
const TOP_CARD: Partial<Record<TableLayout, string>> = {
    column: 'w-[70px]',
    wide: 'w-[86px]',
};

/** A card of a deck on the board, on its side, and an open card with the print round it, in board units. */
const DECK_CARD = { width: 119, height: 85 };
/** From the corner of its place. */
const DECK_INSET = { x: 6, y: 9 };
const OPEN_CARD_WIDTH = 85;
const OPEN_PRINT = { width: 98, height: 127 };
const OPEN_GAP = 4;

/** No open card is narrower, in pixels. */
const LEAST_OPEN_CARD = 64;

/** What is printed on an open card on the board has the size of the usual text, or the card would grow out of its place. */
const OPEN_CARD_PRINT =
    '[--spacing:4px] [--text-heading:22px] [--text-small:14px]';

/** The text on the board, in board units, and the smallest it gets, in pixels. */
const TEXT = 14;
const LEAST_TEXT = 12;

/** What the lamp stands on when the cards lie on the board. */
const ALL_PLACES = {
    x: PLACES.open.x,
    y: PLACES.cards.y,
    width: PLACES.open.width,
    height: PLACES.open.y + PLACES.open.height - PLACES.cards.y,
};

/** The print on the board keeps its colours, as the map under it does. */
const PRINT = cn(
    PLACE_FRAME,
    'border-(--color-plate-edge) bg-(--color-plate) text-on-board forced-color-adjust-none',
);

/** Each edge has a shade of its own, because the next one covers most of it. */
const EDGE_SHADE =
    '**:data-edge:after:absolute **:data-edge:after:inset-0 **:data-edge:after:rounded-card **:data-edge:after:bg-shade-down **:data-edge:after:transition-opacity **:data-edge:after:duration-(--shade-time) **:data-edge:after:ease-in-out';

const sizeOf = ({ width, height }: Size, scale: number) => ({
    width: width * scale,
    height: height * scale,
});

const boxOf = ({ x, y, ...size }: Point & Size, scale: number) => ({
    left: x * scale,
    top: y * scale,
    ...sizeOf(size, scale),
});

/**
 * The two decks and the open cards, in a grid or in their printed places on the board. One stop for Tab, and the arrow keys
 * go on from card to card. On the board they can also be only a picture, while others are in use or none can be taken.
 */
export function Piles({
    game,
    moves,
    layout,
    isDrawingTrips,
    isShaded,
    scale,
    isPicture = false,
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
    /** Pixels for each board unit, when they lie on the board. */
    scale?: number;
    /** Nothing in it can be pressed, reached or found, and it lies in the shade with the board. */
    isPicture?: boolean;
    onPickTrips: () => void;
    onOpenRoutes: () => void;
}) {
    const { view, legalActions } = game;
    const isWatching = isWaiting(game);
    const isSecondCard = view.phase === 'choose_second_card' && !isWatching;
    const isOnBoard = scale !== undefined;
    const isCompact = !isOnBoard && !isFullLayout(layout);
    const hasSquares =
        !isOnBoard && (isSmallLayout(layout) || layout === 'board');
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
    const isTripsPicked = isDrawingTrips && !isPicture;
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
        if (isPicture) {
            return {
                isCompact,
                isShaded,
                isSelected: false,
                className: placeClass,
            };
        }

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

        return isPicture || reason === null || moves.pending !== null
            ? undefined
            : () => toast(reason, { id: 'pile' });
    }

    const hasEdges = isOnBoard || TOP_CARD[layout] !== undefined;
    /** What the top cards of both decks share. */
    const topCard = {
        isFaceDown: true as const,
        className: isOnBoard
            ? 'aspect-auto forced-color-adjust-auto'
            : cn(placeClass, TOP_CARD[layout]),
        style: isOnBoard ? sizeOf(DECK_CARD, scale) : undefined,
    };
    const tripsPile = pile('trips', tripsAction, onPickTrips);
    const cardCount = view.deckCount || view.discardCount;

    return (
        <section
            {...(isPicture
                ? { inert: true }
                : { id: PILES_ID, 'aria-labelledby': 'piles-heading' })}
            data-lamp={isOnBoard ? undefined : 'piles'}
            className={cn(
                // The guide's mark lies over the neighbours, and what the keyboard is on lies over the slip.
                '[&_div:has(>:focus-visible)]:z-2 [&_div:has(>[data-guide-pointer])]:z-1',
                // The land between the cards takes taps and drags. White dashes would not show on it.
                isOnBoard &&
                    'pointer-events-none [--guide-pointer:var(--color-strip)] [&_button]:pointer-events-auto',
            )}
            style={
                isOnBoard
                    ? { fontSize: Math.max(TEXT * scale, LEAST_TEXT) }
                    : undefined
            }
        >
            {isOnBoard && !isPicture && (
                <span
                    data-lamp="piles"
                    className="absolute"
                    style={boxOf(ALL_PLACES, scale)}
                />
            )}
            {!isPicture && (
                <h2 id="piles-heading" className="sr-only">
                    {isSecondCard ? t('Draw one more card') : t('Draw cards')}
                </h2>
            )}
            <div
                className={
                    isOnBoard
                        ? 'contents'
                        : cn('grid items-start', COLUMNS[layout])
                }
            >
                <div
                    className="contents"
                    onKeyDown={(event) => moveFocus(event, event.currentTarget)}
                >
                    {hasCards ? (
                        <Deck
                            layout={layout}
                            scale={scale}
                            place="cards"
                            label={t('Cards')}
                            count={cardCount}
                            hasEdges={hasEdges}
                            isShaded={isShaded}
                            onClick={explain(blindAction)}
                        >
                            <PlayingCard
                                {...pile('cards', blindAction)}
                                {...topCard}
                                back={
                                    <CardBack
                                        kind="cards"
                                        count={cardCount}
                                        isShuffled={view.deckCount === 0}
                                        isCompact={isCompact}
                                        isOnBoard={isOnBoard}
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
                            isShaded={isShaded}
                            box={isOnBoard && boxOf(PLACES.cards, scale)}
                        >
                            {t('No cards left')}
                        </EmptyPlace>
                    )}
                    {view.tripDeckCount > 0 ? (
                        <Deck
                            layout={layout}
                            scale={scale}
                            place="trips"
                            label={t('Trips')}
                            count={view.tripDeckCount}
                            fullCount={FULL_TRIPS}
                            hasEdges={hasEdges}
                            isShaded={isShaded && !isTripsPicked}
                            data-lamp={isPicture ? undefined : 'trips-deck'}
                            onClick={explain(tripsAction)}
                        >
                            <PlayingCard
                                {...tripsPile}
                                {...topCard}
                                isSelected={
                                    tripsPile.isSelected || isTripsPicked
                                }
                                back={
                                    <CardBack
                                        kind="trips"
                                        count={view.tripDeckCount}
                                        isCompact={isCompact}
                                        isOnBoard={isOnBoard}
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
                            isShaded={isShaded}
                            box={isOnBoard && boxOf(PLACES.trips, scale)}
                        >
                            {t('No trips left')}
                        </EmptyPlace>
                    )}
                    <div
                        className={
                            isOnBoard
                                ? 'absolute flex flex-wrap content-center justify-center'
                                : 'contents'
                        }
                        style={
                            isOnBoard
                                ? {
                                      ...boxOf(PLACES.open, scale),
                                      gap: OPEN_GAP * scale,
                                  }
                                : undefined
                        }
                    >
                        {view.faceUp.map((type, place) => (
                            <OpenPlace
                                key={place}
                                scale={scale}
                                isShaded={isShaded}
                                onClick={explain(faceUpActions[place])}
                            >
                                <PlayingCard
                                    {...cardPrint(type)}
                                    {...pile(
                                        String(place),
                                        faceUpActions[place],
                                    )}
                                    {...(isOnBoard && {
                                        className: cn(
                                            'forced-color-adjust-auto',
                                            OPEN_CARD_PRINT,
                                        ),
                                        style: {
                                            width: Math.max(
                                                OPEN_CARD_WIDTH * scale,
                                                LEAST_OPEN_CARD,
                                            ),
                                        },
                                    })}
                                    note={
                                        type !== 'taxi'
                                            ? undefined
                                            : isSecondCard
                                              ? t('1st card only')
                                              : t('Whole turn')
                                    }
                                />
                            </OpenPlace>
                        ))}
                        {Array.from(
                            { length: ROW_LENGTH - view.faceUp.length },
                            (_, place) =>
                                isOnBoard ? (
                                    <OpenPlace
                                        key={`empty-${place}`}
                                        scale={scale}
                                        isShaded={isShaded}
                                    />
                                ) : (
                                    <EmptyPlace
                                        key={`empty-${place}`}
                                        isCompact={isCompact}
                                        className={cn(
                                            placeClass,
                                            'table-side:row-start-1 table-board:row-start-1',
                                        )}
                                    />
                                ),
                        )}
                    </div>
                </div>
                {layout !== 'board' && !hasRoutesOnBoard(layout, false) && (
                    <RoutesButton
                        isShaded={isShaded}
                        onClick={onOpenRoutes}
                        className={cn(
                            'col-span-2',
                            layout === 'wide' && 'min-[1435px]:col-span-1',
                        )}
                    />
                )}
            </div>
        </section>
    );
}

/** Opens the list of routes, where the board has no button for it. */
export function RoutesButton({
    isShaded,
    onClick,
    className,
}: {
    isShaded: boolean;
    onClick: () => void;
    className?: string;
}) {
    return (
        // What the keyboard is on lies over the slip.
        <div
            className={cn('relative grid has-[>:focus-visible]:z-2', className)}
        >
            <TactileButton
                id={ROUTES_BUTTON_ID}
                variant="white"
                onClick={onClick}
                className="px-2"
            >
                {t('Routes')}
            </TactileButton>
            <Shade isShaded={isShaded} className="rounded-enamel" />
        </div>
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

/** The top card, over those under it: as many edges as there is room for, or one. */
function Deck({
    layout,
    scale,
    place,
    label,
    count,
    fullCount,
    hasEdges,
    isShaded,
    children,
    ...props
}: {
    layout: TableLayout;
    scale: number | undefined;
    place: 'cards' | 'trips';
    label: string;
    count: number;
    fullCount?: number;
    /** It shows how thick it is. */
    hasEdges: boolean;
    isShaded: boolean;
    onClick: (() => void) | undefined;
    'data-lamp'?: string;
    children: ReactNode;
}) {
    if (!hasEdges) {
        return (
            <div
                {...props}
                className={cn(
                    'relative grid',
                    (layout === 'side' || layout === 'board') && 'row-start-2',
                )}
            >
                <span className="absolute inset-0 translate-0.75 rounded-card bg-card-stock shadow-rest">
                    <Shade isShaded={isShaded} className="rounded-card" />
                </span>
                {children}
            </div>
        );
    }

    const isOnBoard = scale !== undefined;

    return (
        <div
            {...props}
            className={cn(
                'grid',
                isOnBoard ? 'absolute' : 'relative',
                EDGE_SHADE,
                !isShaded && '**:data-edge:after:opacity-0',
            )}
            style={{
                ...shadeTime(isShaded),
                ...(isOnBoard && boxOf(PLACES[place], scale)),
            }}
        >
            {isOnBoard && <PrintShade isShaded={isShaded} />}
            <CardPile
                label={label}
                labelPlace={isOnBoard ? 'beside' : 'none'}
                count={count}
                fullCount={fullCount}
                mostEdges={MOST_EDGES}
                className={isOnBoard ? PRINT : 'border-0'}
                style={
                    isOnBoard
                        ? ({
                              paddingLeft: DECK_INSET.x * scale,
                              paddingTop: DECK_INSET.y * scale,
                              // The rounding of a card that stands is made for its height.
                              '--radius-card': '5% / 7%',
                          } as CSSProperties)
                        : undefined
                }
            >
                {children}
            </CardPile>
        </div>
    );
}

/** The place of an open card. On the board it is printed, and stays when the card is gone. */
function OpenPlace({
    scale,
    isShaded,
    children,
    onClick,
}: {
    scale: number | undefined;
    isShaded: boolean;
    children?: ReactNode;
    onClick?: () => void;
}) {
    if (scale === undefined) {
        return (
            <div
                onClick={onClick}
                className="grid table-side:row-start-1 table-board:row-start-1"
            >
                {children}
            </div>
        );
    }

    return (
        <div
            onClick={onClick}
            className={cn('relative grid place-items-center', PRINT)}
            style={sizeOf(OPEN_PRINT, scale)}
        >
            <PrintShade isShaded={isShaded} className="-inset-px" />
            {children}
        </div>
    );
}

/** On the print and under the cards, which draw their own. */
function PrintShade({
    isShaded,
    className,
}: {
    isShaded: boolean;
    className?: string;
}) {
    return (
        <Shade
            isShaded={isShaded}
            className={cn(PLACE_FRAME, 'border-transparent', className)}
        />
    );
}

function EmptyPlace({
    isCompact,
    className,
    isShaded = false,
    box = false,
    children,
}: {
    isCompact: boolean;
    className: string;
    isShaded?: boolean;
    /** Where it is printed on the board. */
    box?: CSSProperties | false;
    children?: string;
}) {
    return box ? (
        <div className="absolute grid" style={box}>
            <PrintShade isShaded={isShaded} />
            <span
                className={cn(PRINT, 'grid place-items-center p-1 text-center')}
            >
                {children}
            </span>
        </div>
    ) : (
        <CardPlace
            isCompact={isCompact}
            className={cn('p-0.5 text-xs text-ink', className)}
        >
            {children}
        </CardPlace>
    );
}
