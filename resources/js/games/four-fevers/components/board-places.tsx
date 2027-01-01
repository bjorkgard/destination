import { useLayoutEffect } from 'react';
import type { ComponentProps, CSSProperties, ReactNode } from 'react';
import {
    CardPile,
    EDGE_STEP,
    MOST_TURN,
    PLACE_FRAME,
} from '@/components/table/card-pile';
import { PlayingCard } from '@/components/table/playing-card';
import { t } from '@/lib/i18n';
import { RAISED, milliseconds, move, settle } from '@/lib/motion';
import { cn } from '@/lib/utils';
import { PLACES } from '../lib/board-places';
import type { BoardPlace } from '../lib/board-places';
import type { BoardChange } from '../lib/chain';
import { BOARD } from '../lib/map-view';
import { cardName, feverOf, isEventCard } from '../lib/names';
import { feverStatus, worldNames } from '../lib/world';
import type { WorldSheet } from '../lib/world';
import { FEVERS } from '../types';
import type { Fever, Match, Rules, Table, WorldMap } from '../types';
import { CardDrawing, CityPicture } from './card-picture';
import { EventShape, FeverShape, feverColor } from './fever';
import { ObjectArt, SHADOWS } from './piece-art';
import { useArrowKeys } from './use-arrow-keys';

/** No text on the board is smaller, in pixels. */
const LEAST_TEXT = 12;

/** A card on the board, in board units, and the least width of a used one in pixels, for the longest name of a city. */
const CARD = { width: 118, height: 68, leastWithName: 82 };

/** From one pile to the other in the same place, in board units. */
const PILE_GAP = 4;

/** What is over the cards in the place of a pile, and what is left under them for the edges, in pixels. */
const PILE_HEAD = 17;
const PILE_FOOT = 10;

/** From this scale the long name of the deck and its number have room beside each other. */
const LONG_NAME_SCALE = 0.64;

/** How far over its place the top of a marker lies, in board units. objects.py reads it, to measure under the number. */
const RISE = 6;

/** The size of a text on the board, in board units. */
const textSize = (size: number, scale: number) =>
    Math.max(size, LEAST_TEXT / scale);

/**
 * What all players share: the decks, the used cards, the two tracks and the fevers, in their printed places. They lie under
 * the routes and what stands in the cities. Outside the whole map they are only pictures, and the row of numbers has their
 * sheets. What is seen follows the map, and the names tell a screen reader the end at once.
 */
export function BoardPlaces({
    table: { match: last, map, rules },
    shown: match,
    change,
    scale,
    picture,
    isInUse,
    onOpen,
}: {
    table: Table;
    /** The position that the map shows, which is an earlier one while it plays. */
    shown: Match;
    /** What moves now. Null is nothing. */
    change: BoardChange | null;
    /** Pixels for each board unit. */
    scale: number;
    /** The address of the picture that the objects are cut out of. Null while drawings stand in for them. */
    picture: string | null;
    isInUse: boolean;
    onOpen: (sheet: WorldSheet) => void;
}) {
    const keys = useArrowKeys<HTMLElement>();
    const names = worldNames(last, rules);
    const art = { picture, sheet: map.sheet, scale };
    const { playerDiscard, infectionDiscard } = match;
    /** The room of each pile. */
    const halves = {
        player: {
            scale,
            width: PLACES.playerCards.width,
            height: (PLACES.playerCards.height - PILE_GAP) / 2,
        },
        infection: {
            scale,
            width: (PLACES.infectionCards.width - PILE_GAP) / 2,
            height: PLACES.infectionCards.height,
        },
    };
    /** From the used infection cards to their deck, in pixels. */
    const toDeck = `${-(halves.infection.width + PILE_GAP) * scale}px 0`;
    const { isHit = false, returned = [] } = change?.cards ?? {};
    const usedCard = (card: string | undefined, isInfection = false) =>
        card !== undefined && (
            <UsedCard
                card={card}
                match={match}
                map={map}
                isInfection={isInfection}
            />
        );
    /** The top one of some used infection cards. One that comes from the deck has the one before it under it. */
    const topOf = (cards: string[], isComing: boolean) => (
        <>
            {isComing && cards.length > 1 && (
                <span className="absolute inset-0 grid">
                    {usedCard(cards.at(-2), true)}
                </span>
            )}
            <span
                data-hit={isComing ? toDeck : undefined}
                className="relative grid"
            >
                {usedCard(cards.at(-1), true)}
            </span>
        </>
    );

    useLayoutEffect(() => {
        if (change === null) {
            return;
        }

        const ends = playChange(keys.ref.current!, change);

        return () => ends.forEach((end) => end());
    }, [change, keys.ref]);

    return (
        <section
            aria-label={t('The state of the world')}
            {...keys}
            inert={!isInUse}
            // app.css gives what is in it the colours of the person where those are forced.
            data-places=""
            className="contents text-on-board"
            style={
                {
                    fontSize: textSize(14, scale) * scale,
                    '--pile-gap': `${PILE_GAP * scale}px`,
                    // The rounding of a card that stands is made for its height.
                    '--radius-card': '4% / 7%',
                } as CSSProperties
            }
        >
            <PlaceColours />
            <Place
                at={PLACES.outbreaks}
                scale={scale}
                name={names.outbreaks}
                onClick={() => onOpen('tracks')}
                className="forced-colors:bg-[Canvas]"
            >
                <Outbreaks
                    match={match}
                    before={change?.before}
                    rules={rules}
                    art={art}
                />
            </Place>
            <Place
                at={PLACES.rate}
                scale={scale}
                name={names.rate}
                onClick={() => onOpen('tracks')}
            >
                <Rate
                    match={match}
                    before={change?.before}
                    rules={rules}
                    art={art}
                />
            </Place>
            <span
                className="absolute flex items-end overflow-visible leading-none font-semibold whitespace-nowrap forced-colors:bg-[Canvas]"
                style={{
                    ...boxOf(PLACES.fevers, scale),
                    height: undefined,
                    translate: '0 calc(-100% - 0.35em)',
                }}
            >
                {t('Pieces left')}
            </span>
            <span
                className={cn(
                    PLACE_FRAME,
                    'absolute border-board-line/80 bg-(--color-place) before:absolute before:inset-x-1 before:top-1/2 before:border-t-[0.5px] before:border-board-line/60 after:absolute after:inset-y-1 after:left-1/2 after:border-l-[0.5px] after:border-board-line/60',
                )}
                style={boxOf(PLACES.fevers, scale)}
            />
            {FEVERS.map((fever, index) => {
                const { x, y, width, height } = PLACES.fevers;

                return (
                    <Place
                        key={fever}
                        at={{
                            x: x + (index % 2) * (width / 2),
                            y: y + Math.floor(index / 2) * (height / 2),
                            width: width / 2,
                            height: height / 2,
                        }}
                        scale={scale}
                        name={feverStatus(fever, last, rules).name}
                        onClick={() => onOpen('fevers')}
                    >
                        <FeverPlace
                            fever={fever}
                            match={match}
                            before={change?.before}
                            rules={rules}
                            art={art}
                        />
                    </Place>
                );
            })}
            <Place
                at={PLACES.playerCards}
                scale={scale}
                name={names.playerCards}
                lamp={isInUse ? 'player-cards' : undefined}
                onClick={() => onOpen('player-cards')}
                className="grid grid-rows-2 gap-(--pile-gap)"
            >
                <Pile
                    {...halves.player}
                    label={
                        scale < LONG_NAME_SCALE ? t('Cards') : t('Player cards')
                    }
                    count={match.playerDeckCount}
                    className="border-(--color-print-player)"
                >
                    <Deck isInfection={false} />
                </Pile>
                <Pile
                    {...halves.player}
                    label={t('Used')}
                    count={playerDiscard.length}
                    isUsed
                    className="border-(--color-print-player)"
                >
                    {usedCard(playerDiscard.at(-1))}
                </Pile>
            </Place>
            <Place
                at={PLACES.infectionCards}
                scale={scale}
                name={names.infectionCards}
                onClick={() => onOpen('infection-cards')}
                className="grid grid-cols-2 gap-(--pile-gap)"
            >
                <Pile
                    {...halves.infection}
                    label={t('Infection')}
                    count={match.infectionDeckCount}
                    className="border-(--color-print-infection)"
                >
                    <Deck isInfection />
                </Pile>
                <Pile
                    {...halves.infection}
                    label={t('Used')}
                    count={infectionDiscard.length}
                    isUsed
                    className="col-start-2 row-start-1 border-(--color-print-infection)"
                >
                    {topOf(infectionDiscard, isHit && returned.length === 0)}
                </Pile>
                {returned.length > 0 && (
                    // Over those that are used now, in the same place. Only its movement shows it, so it can leave nothing behind.
                    <Pile
                        {...halves.infection}
                        data-returned={toDeck}
                        aria-hidden
                        label={t('Used')}
                        count={returned.length}
                        isUsed
                        className="pointer-events-none col-start-2 row-start-1 border-transparent bg-transparent text-transparent opacity-0"
                    >
                        {topOf(returned, isHit)}
                    </Pile>
                )}
            </Place>
        </section>
    );
}

/** Starts what moves in these places, and gives what ends it. Nothing takes longer than a thing that lands. */
export function playChange(
    places: Element,
    { cards: { isHit, returned }, share }: BoardChange,
): (() => void)[] {
    const settling = share * milliseconds(places, '--time-settle');
    const moving = share * milliseconds(places, '--time-move');
    // The card of an epidemic first, and then the pile.
    const turn = isHit && returned.length > 0 ? settling / 2 : moving;
    const all = (
        name: string,
        play: (part: Element, value: string) => (Animation | null)[],
    ) =>
        [...places.querySelectorAll(`[${name}]`)].flatMap((part) =>
            play(part, part.getAttribute(name)!).map(
                (animation) => () => animation?.finish(),
            ),
        );

    return [
        ...all('data-from', (part, translate) => [
            move(part, { translate }, moving),
        ]),
        ...[...places.querySelectorAll('[data-lands]')].map((part) =>
            settle(part, { translate: RAISED, opacity: 0 }, 0, settling),
        ),
        ...all('data-hit', (part, translate) => [
            move(part, { translate, opacity: 0 }, turn),
        ]),
        ...all('data-returned', (part, translate) => {
            const timing = {
                delay: isHit ? turn : 0,
                duration: turn,
                easing: 'ease-in-out',
                // It lies there while the card comes.
                fill: 'backwards',
            } as const;

            return [
                part.animate({ translate: ['0 0', translate] }, timing),
                part.animate({ opacity: [1, 1, 1, 0] }, timing),
            ];
        }),
    ];
}

const boxOf = ({ x, y, width, height }: BoardPlace, scale: number) => ({
    left: (x - BOARD.left) * scale,
    top: y * scale,
    width: width * scale,
    height: height * scale,
});

function Place({
    at,
    scale,
    name,
    lamp,
    className,
    ...props
}: Pick<ComponentProps<'button'>, 'onClick' | 'className' | 'children'> & {
    at: BoardPlace;
    scale: number;
    name: string;
    lamp?: string;
}) {
    return (
        <button
            type="button"
            aria-label={name}
            data-lamp={lamp}
            className={cn(
                'absolute cursor-pointer text-start outline-none hover:brightness-115 focus-visible:z-1 focus-visible:rounded-piece focus-visible:focus-table',
                className,
            )}
            style={boxOf(at, scale)}
            {...props}
        />
    );
}

/** A pile whose edges stay inside its half of the place, also when it is high and the board small. */
function Pile({
    scale,
    width,
    height,
    className,
    ...props
}: ComponentProps<typeof CardPile> & {
    scale: number;
    /** Of its half of the place, in board units. */
    width: number;
    height: number;
}) {
    const cardWidth = Math.max(
        CARD.width * scale,
        props.isUsed ? CARD.leastWithName : 0,
    );
    // As high in both places, and the one of the infection cards is the lowest.
    const cardHeight = Math.min(
        CARD.height * scale,
        PLACES.infectionCards.height * scale - PILE_HEAD - PILE_FOOT,
    );
    let room = Math.min(
        width * scale - cardWidth,
        height * scale - PILE_HEAD - cardHeight,
    );

    // A turned card is higher than a straight one, and the name of the pile is higher than PILE_HEAD in a large window.
    if (props.isUsed) {
        const head = 1.35 * textSize(14, scale) * scale + 2;
        const sway = cardWidth * Math.sin((MOST_TURN * Math.PI) / 180);

        room = Math.min(room, height * scale - head - cardHeight - sway + 3);
    }

    return (
        <CardPile
            className={cn('min-h-0 min-w-0 bg-(--color-place)', className)}
            mostEdges={Math.floor((room - 3) / EDGE_STEP)}
            style={
                {
                    '--card-width': `${cardWidth}px`,
                    '--card-height': `${cardHeight}px`,
                } as CSSProperties
            }
            {...props}
        />
    );
}

/** The back of a deck: a globe for the cards of the players, and a germ for the infections. */
function Deck({ isInfection }: { isInfection: boolean }) {
    const colour = `var(--color-back-${isInfection ? 'infection' : 'player'})`;

    return (
        <PlayingCard
            isFaceDown
            aria-hidden
            className="aspect-auto h-(--card-height) w-(--card-width) [&_[data-side]]:border-0"
            back={
                <svg
                    viewBox="0 0 112 64"
                    className="overflow-visible"
                    style={{
                        backgroundImage: `linear-gradient(135deg, color-mix(in oklab, ${colour}, white 24%), ${colour} 50%, color-mix(in oklab, ${colour}, black 22%))`,
                    }}
                    fill="none"
                    stroke="currentColor"
                >
                    <g className="text-board-line">
                        <rect
                            x={4}
                            y={4}
                            width={104}
                            height={56}
                            rx={2}
                            opacity={0.7}
                        />
                        {isInfection ? (
                            <g strokeWidth={2.4} strokeLinecap="round">
                                {Array.from({ length: 8 }, (_, index) => (
                                    <path
                                        key={index}
                                        d="M56 20V12.5M54.5 11.5H57.5"
                                        transform={`rotate(${index * 45} 56 32)`}
                                    />
                                ))}
                                <circle
                                    cx={56}
                                    cy={32}
                                    r={12}
                                    className="fill-(--color-deck-infection)"
                                />
                                <path d="M52 29V29.1M60.5 31V31.1M55.5 37V37.1" />
                            </g>
                        ) : (
                            <g strokeWidth={1.3}>
                                <circle
                                    cx={56}
                                    cy={32}
                                    r={20}
                                    strokeWidth={2}
                                    className="fill-(--color-deck-player)"
                                />
                                <ellipse cx={56} cy={32} rx={8.6} ry={20} />
                                <path d="M36 32H76M56 12V52M38.7 22H73.3M38.7 42H73.3" />
                            </g>
                        )}
                    </g>
                </svg>
            }
        />
    );
}

/** The picture on a used card. Round it is the edge of the card. */
const IN_CARD = 'm-0.5 mt-0 min-h-0 flex-1';

/** The card that was used last: its name on the colour of its fever, over that part of the map, or the drawing of an event. */
function UsedCard({
    card,
    match,
    map,
    isInfection,
}: {
    card: string;
    match: Match;
    map: WorldMap;
    isInfection: boolean;
}) {
    const fever = feverOf(card, match, map);
    const city = map.cities.find(({ id }) => id === card);
    const isEpidemic = card === 'epidemic';

    return (
        <span
            className={cn(
                'flex h-(--card-height) w-(--card-width) flex-col overflow-hidden rounded-card border-[0.5px] border-key text-key shadow-rest',
                // An infection card has a dark edge, so that the two are never mixed up.
                isInfection ? 'bg-key' : 'bg-card-stock',
            )}
        >
            {/* The symbol comes last and goes to a line that is cut off when the name leaves no room for it. The map has it too. */}
            <span
                className={cn(
                    'flex h-[1.5em] shrink-0 flex-row-reverse flex-wrap items-center justify-end gap-x-[0.25em] overflow-hidden px-[0.15em] leading-[1.5] font-semibold whitespace-nowrap forced-colors:bg-[CanvasText]! forced-colors:text-[Canvas]!',
                    fever === null && 'bg-key text-white',
                    isEpidemic && 'bg-(--color-deck-infection)',
                )}
                style={
                    fever === null
                        ? undefined
                        : { backgroundColor: feverColor(fever) }
                }
            >
                <span>
                    {fever === null && !isEpidemic
                        ? t('Event')
                        : cardName(card, map)}
                </span>
                {fever === null ? (
                    <EventShape className="my-[0.32em] size-[0.86em]" />
                ) : (
                    <FeverShape
                        fever={fever}
                        className="my-[0.32em] size-[0.86em]"
                    />
                )}
            </span>
            {city !== undefined && fever !== null ? (
                <CityPicture
                    city={city}
                    fever={fever}
                    map={map}
                    isInfection={isInfection}
                    className={IN_CARD}
                />
            ) : (
                <span className="relative grid min-h-0 flex-1 grid-rows-1 place-items-center">
                    {/* Never as high as the drawing, or it shows under it on a low board. */}
                    <EventShape className="size-[1.6em] max-h-3/4" />
                    {/* Over the mark, which shows when the drawing is hidden or has failed. */}
                    {isEventCard(card) && (
                        <CardDrawing
                            name={card}
                            map={map}
                            className={cn(
                                IN_CARD,
                                'absolute inset-0 bg-transparent',
                            )}
                        />
                    )}
                </span>
            )}
        </span>
    );
}

/** What several of the drawings are painted with. The shades of glass and wood are the light of the table. */
function PlaceColours() {
    const across = { x1: 0, x2: 1, y1: 0, y2: 0 };

    return (
        <svg aria-hidden className="absolute size-0">
            <defs>
                <radialGradient id="place-shadow">
                    <stop offset={0.35} stopColor="#01040d" stopOpacity={0.8} />
                    <stop offset={1} stopColor="#01040d" stopOpacity={0} />
                </radialGradient>
                <radialGradient id="place-dome" cx={0.34} cy={0.28} r={0.8}>
                    <stop stopColor="#fff" stopOpacity={0.8} />
                    <stop offset={0.4} stopColor="#fff" stopOpacity={0.12} />
                    <stop offset={1} stopOpacity={0.2} />
                </radialGradient>
                <linearGradient id="place-wall" {...across}>
                    <stop stopColor="#fff" stopOpacity={0.35} />
                    <stop offset={0.35} stopColor="#fff" stopOpacity={0.05} />
                    <stop offset={1} stopOpacity={0.5} />
                </linearGradient>
                <linearGradient id="place-glass" {...across}>
                    <stop stopColor="#e8f6ff" stopOpacity={0.75} />
                    <stop offset={0.2} stopColor="#bfe2fb" stopOpacity={0.22} />
                    <stop offset={0.7} stopColor="#9ccaf0" stopOpacity={0.16} />
                    <stop offset={1} stopColor="#d8efff" stopOpacity={0.6} />
                </linearGradient>
            </defs>
        </svg>
    );
}

/** A drawing that fills its place, in board units. */
function Drawing({
    width,
    height,
    children,
}: {
    width: number;
    height: number;
    children: ReactNode;
}) {
    return (
        <svg
            viewBox={`0 0 ${width} ${height}`}
            aria-hidden
            className="pointer-events-none absolute inset-0 size-full overflow-visible"
        >
            {children}
        </svg>
    );
}

function Text({
    x,
    y,
    size,
    className,
    children,
    ...props
}: {
    x: number;
    y: number;
    size: number;
    className?: string;
    /** What lands there, when it does. */
    'data-lands'?: string;
    children: ReactNode;
}) {
    return (
        <text
            {...props}
            x={x}
            y={y}
            dy="0.35em"
            fontSize={size}
            textAnchor="middle"
            className={cn('fill-on-board font-bold', className)}
        >
            {children}
        </text>
    );
}

/** What the objects in the places are cut out of, and the pixels for each board unit. */
type Art = {
    picture: string | null;
    sheet: WorldMap['sheet'];
    scale: number;
};

/**
 * An object of the sheet, with its shadow and the dark edge of those on the map. The drawing stands in for it without the
 * picture, and in forced colours, where it follows the person.
 */
function Solid({
    name,
    x,
    y,
    art: { picture, sheet, scale },
    children,
}: {
    name: string;
    x: number;
    y: number;
    art: Art;
    children: ReactNode;
}) {
    const object = { name, x: 0, y: 0, size: scale };

    return (
        <>
            {picture !== null && (
                // In pixels, as the map, because the edge is one of them.
                <g
                    transform={`translate(${x} ${y}) scale(${1 / scale})`}
                    className="forced-colors:hidden"
                >
                    <g opacity={SHADOWS.object}>
                        <ObjectArt
                            picture={picture}
                            sheet={sheet}
                            object={object}
                            part="shadow"
                        />
                    </g>
                    <g filter="url(#object-edge)">
                        <ObjectArt
                            picture={picture}
                            sheet={sheet}
                            object={object}
                        />
                    </g>
                </g>
            )}
            <g
                className={
                    picture === null ? undefined : 'hidden forced-colors:inline'
                }
                data-stand-in=""
            >
                {children}
            </g>
        </>
    );
}

/** The marker of a track with its number: a block with six sides or a round token. The drawing is round in both. */
function Marker({
    track,
    x,
    y,
    from,
    art,
    size,
    children,
}: {
    track: 'outbreaks' | 'rate';
    x: number;
    y: number;
    /** Where it was. */
    from: { x: number; y: number };
    art: Art;
    size: number;
    children: ReactNode;
}) {
    const colour = `var(--color-marker-${track})`;
    const radius = 14.5;
    const wall = `M${-radius} ${-RISE}V0A${radius} ${radius} 0 0 0 ${radius} 0V${-RISE}Z`;
    const dark = `color-mix(in oklab, ${colour}, black 48%)`;

    return (
        <g
            data-marker=""
            data-from={
                from.x === x && from.y === y
                    ? undefined
                    : `${from.x - x}px ${from.y - y}px`
            }
        >
            <Solid name={`marker-${track}`} x={x} y={y} art={art}>
                <g transform={`translate(${x} ${y})`}>
                    <ellipse
                        cx={6}
                        cy={6}
                        rx={20}
                        ry={17}
                        fill="url(#place-shadow)"
                    />
                    <path d={wall} fill={dark} />
                    <path d={wall} fill="url(#place-wall)" />
                    <circle cy={-RISE} r={radius} fill={colour} />
                    <circle cy={-RISE} r={radius} fill="url(#place-dome)" />
                    <circle
                        cy={-RISE}
                        r={0.8 * radius}
                        fill={colour}
                        stroke={dark}
                        strokeOpacity={0.55}
                    />
                </g>
            </Solid>
            <Text
                x={x}
                y={y - RISE}
                size={size}
                className="fill-(--color-print)"
            >
                {children}
            </Text>
        </g>
    );
}

const hexagon = (x: number, y: number, radius: number) =>
    `M${Array.from({ length: 6 }, (_, corner) => {
        const angle = (corner * Math.PI) / 3;

        return `${(x + radius * Math.sin(angle)).toFixed(1)} ${(y - radius * Math.cos(angle)).toFixed(1)}`;
    }).join('L')}Z`;

/** Two columns down to the place where the team loses. */
function Outbreaks({
    match: { outbreaks },
    before,
    rules: { outbreaks: last },
    art,
}: {
    match: Match;
    /** The position that the map came from, while it plays. */
    before: Match | undefined;
    rules: Rules;
    art: Art;
}) {
    const { width, height } = PLACES.outbreaks;
    const size = textSize(14, art.scale);
    const digit = textSize(16, art.scale);
    const first = size + 24;
    const at = (step: number) => ({
        x: 26 + (step % 2) * 50,
        y: first + (step * (height - 19 - first)) / last,
    });
    const steps = Array.from({ length: last + 1 }, (_, step) => step);
    const end = at(last);

    return (
        <Drawing width={width} height={height}>
            <text x={6} y={size} fontSize={size} className={TITLE}>
                {t('Outbreaks')}
            </text>
            <path
                d={`M${steps.map((step) => `${at(step).x} ${at(step).y}`).join('L')}`}
                strokeWidth={1.6}
                strokeDasharray="3 3"
                className="fill-none stroke-board-line opacity-75"
            />
            {steps.map((step) => {
                const { x, y } = at(step);
                const isLast = step === last;

                return (
                    <g key={step}>
                        {isLast && (
                            <path
                                d={hexagon(x, y, 21)}
                                strokeWidth={1.6}
                                className="fill-(--color-print) stroke-(--color-loss) forced-colors:stroke-[CanvasText]"
                            />
                        )}
                        <path
                            d={hexagon(x, y, 17)}
                            strokeWidth={1.8}
                            strokeLinejoin="round"
                            style={{
                                fill: isLast
                                    ? 'var(--color-loss)'
                                    : 'var(--color-place)',
                                stroke: `color-mix(in oklab, var(--color-board-line), var(--color-marker-outbreaks) ${(80 * step) / last}%)`,
                            }}
                        />
                        <Text x={x} y={y} size={digit}>
                            {step}
                        </Text>
                    </g>
                );
            })}
            <text
                x={end.x + 27}
                y={end.y}
                dy="0.35em"
                fontSize={size}
                className={TITLE}
            >
                {t('Lost')}
            </text>
            <Marker
                track="outbreaks"
                {...at(outbreaks)}
                from={at(before?.outbreaks ?? outbreaks)}
                art={art}
                size={digit}
            >
                {outbreaks}
            </Marker>
        </Drawing>
    );
}

/** As the names of the cities, since the land may lie under it. */
const TITLE =
    'fill-on-board stroke-(--color-print) [stroke-width:4] [stroke-linejoin:round] [paint-order:stroke] font-semibold';

function Rate({
    match: { infectionRate, infectionStep },
    before,
    rules: { infectionRates },
    art,
}: {
    match: Match;
    before: Match | undefined;
    rules: Rules;
    art: Art;
}) {
    const { width, height } = PLACES.rate;
    const size = textSize(14, art.scale);
    const digit = textSize(17, art.scale);
    const at = (step: number) => 18 + 42 * step;
    const middle = 24;
    const line = 47 + 0.62 * size;

    return (
        <Drawing width={width} height={height}>
            <rect
                y={3}
                width={width}
                height={height - 6}
                rx={21}
                className="fill-(--color-place)"
            />
            <path
                d={`M${at(0)} ${middle}H${at(infectionRates.length - 1)}`}
                strokeWidth={2.4}
                className="stroke-(--color-print-infection)"
            />
            {infectionRates.map((rate, step) => (
                <g key={step}>
                    <circle
                        cx={at(step)}
                        cy={middle}
                        r={17.5}
                        strokeWidth={1.6}
                        className="fill-[color-mix(in_oklab,var(--color-print-infection)_24%,var(--color-print))] stroke-(--color-print-infection)"
                    />
                    <Text x={at(step)} y={middle} size={digit}>
                        {rate}
                    </Text>
                </g>
            ))}
            <path
                d={`M16 ${line}H66M222 ${line}H262`}
                strokeWidth={1.2}
                className="stroke-(--color-print-infection) opacity-80"
            />
            <Text x={at(3)} y={line} size={size} className="font-semibold">
                {t('Infection rate')}
            </Text>
            <Marker
                track="rate"
                x={at(infectionStep - 1)}
                y={middle + 2}
                from={{
                    x: at((before?.infectionStep ?? infectionStep) - 1),
                    y: middle + 2,
                }}
                art={art}
                size={digit}
            >
                {infectionRate}
            </Marker>
        </Drawing>
    );
}

/** The vial of a fever, filled when it is cured, and how many of its pieces are left. The vial of an eradicated one is dim. */
function FeverPlace({
    fever,
    match,
    before = match,
    rules,
    art,
}: {
    fever: Fever;
    match: Match;
    before: Match | undefined;
    rules: Rules;
    art: Art;
}) {
    const { state, left, isFew } = feverStatus(fever, match, rules);
    const size = textSize(21, art.scale);
    const isCured = state !== 'spreading';
    const had = feverStatus(fever, before, rules).state;

    return (
        <Drawing width={76} height={76}>
            <g
                data-lands={isCured && had === 'spreading' ? 'vial' : undefined}
                {...(state === 'eradicated' && GONE)}
            >
                <Solid
                    name={`vial-${fever}${isCured ? '-full' : ''}`}
                    x={23}
                    y={57.5}
                    art={art}
                >
                    <Vial fever={fever} isFull={isCured} />
                </Solid>
            </g>
            <FeverShape
                fever={fever}
                x={45.5}
                y={8}
                width={17}
                height={17}
                className="size-auto"
                style={{ color: feverColor(fever) }}
            />
            {isFew && (
                <rect
                    data-few=""
                    x={42}
                    y={27.5}
                    width={24}
                    height={23}
                    rx={3}
                    strokeWidth={2}
                    className="fill-none stroke-white forced-colors:stroke-[CanvasText]"
                />
            )}
            <Text
                x={54}
                y={39}
                size={size}
                data-lands={
                    state === 'eradicated' && had !== state
                        ? 'cross'
                        : undefined
                }
            >
                {state === 'eradicated' ? '✕' : left}
            </Text>
            {state === 'cured' && (
                <path
                    data-cured=""
                    d="M47 62L52 67L61.5 56.5"
                    strokeWidth={3}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="fill-none stroke-white forced-colors:stroke-[CanvasText]"
                />
            )}
        </Drawing>
    );
}

/** Dims the vial. Never the symbol, which alone tells the fevers apart without colour. */
const GONE = { opacity: 0.4, 'data-gone': '' };

/** A small bottle that stands on its foot, until the object is there. */
function Vial({ fever, isFull }: { fever: Fever; isFull: boolean }) {
    const colour = feverColor(fever);
    const body =
        'M10 32V61.4A13 4.6 0 0 0 36 61.4V32Q36 26 29.5 22H16.5Q10 26 10 32Z';
    const cap = 'M15.4 14V22A7.6 2.8 0 0 0 30.6 22V14Z';

    return (
        <>
            <ellipse cx={31} cy={63} rx={20} ry={7} fill="url(#place-shadow)" />
            <path d={body} className="fill-(--color-sea)" />
            {isFull && (
                <>
                    <path
                        d="M11.8 37V60.8A11.2 4 0 0 0 34.2 60.8V37Z"
                        fill={colour}
                    />
                    <path
                        d="M11.8 37V60.8A11.2 4 0 0 0 34.2 60.8V37Z"
                        fill="url(#place-wall)"
                    />
                    <ellipse
                        cx={23}
                        cy={37}
                        rx={11.2}
                        ry={3.8}
                        fill={`color-mix(in srgb, ${colour}, white 45%)`}
                    />
                </>
            )}
            <path
                d={body}
                fill="url(#place-glass)"
                className="stroke-board-line"
            />
            <path
                d="M14 35V57"
                strokeWidth={2.6}
                strokeLinecap="round"
                className="stroke-white opacity-80"
            />
            <path d={cap} fill={colour} />
            <path d={cap} fill="url(#place-wall)" />
            <ellipse
                cx={23}
                cy={14}
                rx={7.6}
                ry={2.8}
                fill={`color-mix(in srgb, ${colour}, white 30%)`}
            />
        </>
    );
}
