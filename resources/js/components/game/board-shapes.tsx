import type { SVGProps } from 'react';
import {
    PlayerMarker,
    TypeBadge,
    isRoundBadge,
    playerColor,
    typeColor,
} from '@/components/game/badges';
import { SHADE_FADE, shadeTime } from '@/components/table/marks';
import { Painted } from '@/components/table/piece';
import {
    STATION_RADIUS,
    badgePlace,
    findRoute,
    findStation,
    routeLine,
    turnedBack,
} from '@/lib/game';
import { LAND, PARKS, shapePath } from '@/lib/land';
import { cn } from '@/lib/utils';
import type { Point, Size } from '@/lib/game';
import type { GameMap, MarkedTrip, Route, Station, Trip } from '@/types/game';

/** The space that a route leaves free at each station, in board units like everything here. */
const STATION_GAP = 19;

const CAR_GAP = 4;

/** Where the shadow of a piece falls on the screen, in pixels. */
const PIECE_SHADOW: Point = { x: 2, y: 4 };

/** Pins keep their size at every scale, so these are pixels. */
const PIN_SIZE = 24;
const PIN_DISTANCE = 20;

/** In board units. Pins never stand beside it. */
const MAP: Size = { width: 1200, height: 800 };

type RouteProps = {
    route: Route;
    map: GameMap;
    parallelShift: number;
};

/** Land and parks over the water of the background. The stroke softens the corners. */
export function Land({ map }: { map: GameMap }) {
    return (
        <g aria-hidden strokeWidth={6} strokeLinejoin="round">
            {LAND.map((shape, index) => (
                <path
                    key={index}
                    d={shapePath(shape, map)}
                    className="fill-board-land stroke-board-land"
                />
            ))}
            {PARKS.map((shape, index) => (
                <path
                    key={index}
                    d={shapePath(shape, map)}
                    className="fill-board-park stroke-board-park"
                />
            ))}
        </g>
    );
}

/** Lettering as on a printed board: capitals on land, the largest for the island, and leaning letters on water. */
const AREA_LETTERS = {
    island: { fontSize: 16, letterSpacing: '0.15em' },
    district: { fontSize: 14, letterSpacing: '0.07em' },
    water: { fontSize: 16, letterSpacing: '0.05em', fontStyle: 'italic' },
};

/** The middle of each name, where the drawn map is calm and no route or station name comes near. */
const AREA_NAMES: [
    lines: string[],
    x: number,
    y: number,
    kind: keyof typeof AREA_LETTERS,
][] = [
    [['HISINGEN'], 220, 114, 'island'],
    [['LUNDBY'], 355, 275, 'district'],
    [['ÖRGRYTE'], 973, 426, 'district'],
    [['VÄSTRA', 'FRÖLUNDA'], 322, 656, 'district'],
    [['SÖDRA', 'SKÄRGÅRDEN'], 88, 550, 'district'],
    [['Göta älv'], 200, 484, 'water'],
    [['Delsjön'], 1030, 523, 'water'],
];

/** Proper names, the same in every language. */
export function AreaLabels() {
    return (
        <g
            aria-hidden
            fontWeight={600}
            textAnchor="middle"
            className="fill-game-on-navy-muted"
        >
            {AREA_NAMES.map(([lines, x, y, kind]) => (
                // Capitals are about 12 units high, so the baseline is 6 under their middle.
                <text
                    key={x}
                    y={y + 6 - 9 * (lines.length - 1)}
                    {...AREA_LETTERS[kind]}
                >
                    {lines.map((line, index) => (
                        <tspan key={line} x={x} dy={index === 0 ? 0 : 18}>
                            {line}
                        </tspan>
                    ))}
                </text>
            ))}
        </g>
    );
}

/** What the lowered lamp leaves in the dark. It covers the whole board, or one thing drawn above that. */
export function Shade({
    isShaded,
    ...place
}: { isShaded: boolean } & SVGProps<SVGRectElement>) {
    return (
        <rect
            {...place}
            className={cn(
                'pointer-events-none fill-shade-down',
                SHADE_FADE,
                !isShaded && 'opacity-0',
            )}
            style={shadeTime(isShaded)}
        />
    );
}

/** Lets a route be drawn from left to right, from where its bed starts. */
function routeTransform({ x, y, angle }: ReturnType<typeof routeLine>): string {
    return `translate(${x} ${y}) rotate(${angle}) translate(${STATION_GAP} 0)`;
}

/** The place of a bed. Half of each line round it shows outside, and keeps its pixels at every scale. */
function bedOf(line: ReturnType<typeof routeLine>, height: number) {
    return {
        y: -height / 2,
        width: line.length - 2 * STATION_GAP,
        height,
        rx: 2,
        vectorEffect: 'non-scaling-stroke',
    };
}

/** How wide a free route is. */
const freeWidth = (isOverview: boolean) => (isOverview ? 12 : 11);

/** How wide the pieces of a claimed route are. Yours stand out, and those of others lie back, so that free routes are found first. */
const pieceWidth = (isOwn: boolean, isOverview: boolean) =>
    isOwn ? 12 : isOverview ? 8 : 9;

/** The mark round a bed: a whole white line for a picked route, a dashed one for the last move. */
function BedMark({
    bed,
    isDashed,
}: {
    bed: ReturnType<typeof bedOf>;
    isDashed: boolean;
}) {
    return (
        <>
            <rect
                {...bed}
                strokeWidth={12}
                strokeDasharray={isDashed ? '8 4' : undefined}
                className="fill-none stroke-white"
            />
            <rect {...bed} strokeWidth={8} className="fill-key stroke-key" />
        </>
    );
}

/** The mark of a route that another player claimed since your last move. It goes under all routes, or it would cover a parallel one. */
export function LastMoveMark({
    route,
    map,
    parallelShift,
    isOverview,
}: RouteProps & { isOverview: boolean }) {
    const line = routeLine(route, map, parallelShift);
    const height = pieceWidth(false, isOverview);

    return (
        <g data-last-move={route.id} transform={routeTransform(line)}>
            <BedMark bed={bedOf(line, height)} isDashed />
        </g>
    );
}

/**
 * The white line round a route you can claim, in the overview, where lines round the steps would fill the gaps.
 * It goes under all routes, or it would cover the steps of a parallel one. 1.5 px show outside the dark edge.
 */
export function ClaimLine({ route, map, parallelShift }: RouteProps) {
    const line = routeLine(route, map, parallelShift);

    return (
        <g data-claim-line={route.id} transform={routeTransform(line)}>
            <rect
                {...bedOf(line, freeWidth(true))}
                strokeWidth={7}
                className="fill-none stroke-white"
            />
        </g>
    );
}

/**
 * A route as steps on one dark bed, or the pieces of its owner, its marks round the bed, and a text for the mouse. In the
 * overview the pieces are one unbroken bar, so that it never looks like a free route.
 */
export function RouteShape({
    route,
    map,
    parallelShift,
    hoverText,
    scale,
    isOverview,
    owner,
    isOwn,
    isClosed,
    isClaimable,
    isSelected,
}: RouteProps & {
    hoverText: string;
    scale: number;
    isOverview: boolean;
    owner: number | undefined;
    /** The viewer is the owner. */
    isOwn: boolean;
    isClosed: boolean;
    isClaimable: boolean;
    isSelected: boolean;
}) {
    const line = routeLine(route, map, parallelShift);
    const isClaimed = owner !== undefined;
    const height = isClaimed
        ? pieceWidth(isOwn, isOverview)
        : freeWidth(isOverview);
    const bed = bedOf(line, height);
    const length = bed.width;
    const stepCount = isClaimed && isOverview ? 1 : route.length;
    const stepLength = (length - CAR_GAP * (stepCount - 1)) / stepCount;
    const steps = Array.from({ length: stepCount }, (_, step) => ({
        x: step * (stepLength + CAR_GAP),
        y: -height / 2,
        width: stepLength,
        height,
    }));

    return (
        <g
            data-route={route.id}
            data-lamp={isSelected ? 'route' : undefined}
            transform={routeTransform(line)}
        >
            <title>{hoverText}</title>
            {isSelected && <BedMark bed={bed} isDashed={false} />}
            {isClosed ? (
                <>
                    <line
                        x2={length}
                        stroke={typeColor(null)}
                        strokeWidth={2}
                        strokeDasharray="6 6"
                    />
                    {/* Without a bed the pointer would only find the dashes. */}
                    <line
                        x2={length}
                        stroke="transparent"
                        strokeWidth={height}
                    />
                </>
            ) : (
                <rect
                    {...bed}
                    strokeWidth={4}
                    className="fill-game-navy stroke-game-navy"
                />
            )}
            {/* Round the pieces and not on them, since each one falls to its own full strength. */}
            <g className={isClaimed && !isOwn ? 'opacity-60' : undefined}>
                {isClaimed && !isOverview ? (
                    <PlacedPieces
                        seat={owner}
                        places={steps}
                        angle={line.angle}
                        scale={scale}
                    />
                ) : (
                    !isClosed &&
                    steps.map((step) => (
                        <rect
                            key={step.x}
                            data-piece={isClaimed ? '' : undefined}
                            {...step}
                            rx={2}
                            fill={
                                isClaimed
                                    ? playerColor(owner)
                                    : typeColor(route.type)
                            }
                            stroke={
                                isClaimable && !isOverview ? 'white' : undefined
                            }
                            strokeWidth={1.5}
                            vectorEffect="non-scaling-stroke"
                        />
                    ))
                )}
            </g>
        </g>
    );
}

/** Painted pieces inside the turned group of a route, and their shadows, which stay on the board while the pieces fall. */
function PlacedPieces({
    seat,
    places,
    angle,
    scale,
}: {
    seat: number;
    places: { x: number; y: number; width: number; height: number }[];
    angle: number;
    scale: number;
}) {
    const shadow = turnedBack(PIECE_SHADOW, angle);
    const isRightToLeft = Math.abs(angle) > 90;

    return (
        <>
            {places.map((place) => (
                <rect
                    key={place.x}
                    {...place}
                    x={place.x + shadow.x / scale}
                    y={place.y + shadow.y / scale}
                    rx={4 / scale}
                    className="fill-[rgb(var(--shade)/0.45)]"
                />
            ))}
            {places.map((place) => (
                <g key={place.x} data-piece="">
                    {/* Upside down on the screen otherwise, with the light from below. */}
                    <g transform={isRightToLeft ? 'scale(1 -1)' : undefined}>
                        {/* The paint is in pixels, so its outline is the same at every scale. */}
                        <svg
                            {...place}
                            viewBox={`0 0 ${place.width * scale} ${place.height * scale}`}
                        >
                            <Painted seat={seat} isPlain />
                        </svg>
                    </g>
                </g>
            ))}
        </>
    );
}

/** The type of an open route, or the owner of a claimed one. */
export function RouteBadge({
    route,
    map,
    parallelShift,
    isOverview,
    owner,
    markerSize,
    isClosed,
    isShaded,
}: RouteProps & {
    isOverview: boolean;
    owner: number | undefined;
    /** Undefined when there is no room for the owner's marker. */
    markerSize: number | undefined;
    isClosed: boolean;
    isShaded: boolean;
}) {
    const size = owner !== undefined ? markerSize : isOverview ? undefined : 22;

    if (isClosed || size === undefined) {
        return null;
    }

    const { x, y } = badgePlace({ route, map, parallelShift }, isOverview);
    const box = {
        x: x - size / 2,
        y: y - size / 2,
        width: size,
        height: size,
    };

    return (
        <>
            {owner === undefined ? (
                <TypeBadge type={route.type} isOnBoard {...box} />
            ) : (
                <PlayerMarker seat={owner} {...box} />
            )}
            <Shade
                isShaded={isShaded}
                {...box}
                rx={
                    owner === undefined && !isRoundBadge(route.type)
                        ? 6
                        : size / 2
                }
            />
        </>
    );
}

export function StationMark({
    station: { id, x, y },
    isSelected,
    isShaded,
}: {
    station: Station;
    isSelected: boolean;
    isShaded: boolean;
}) {
    return (
        <g data-station-mark={id} transform={`translate(${x} ${y})`}>
            {isSelected && <circle r={17.5} className="fill-game-sky" />}
            <circle r={STATION_RADIUS} fill="white" />
            <circle r={12} className="fill-game-navy" />
            <circle r={9} fill="white" />
            <Shade
                isShaded={isShaded}
                x={-STATION_RADIUS}
                y={-STATION_RADIUS}
                width={2 * STATION_RADIUS}
                height={2 * STATION_RADIUS}
                rx={STATION_RADIUS}
            />
        </g>
    );
}

/** Where a name stands, from the centre of the station to the first baseline. */
const NAME_PLACES: Record<
    string,
    [anchor: 'start' | 'middle' | 'end', x: number, y: number]
> = {
    aspero: ['end', -14, 5],
    kopstadso: ['start', 14, 6],
    saltholmen: ['end', -4, -18],
    kungssten: ['start', -16, 30],
    opaltorget: ['end', -14, 6],
    'frolunda-torg': ['start', 8, 24],
    'axel-dahlstroms-torg': ['start', -4, 38],
    mariaplan: ['start', 12, 22],
    klippan: ['end', -14, -6],
    eriksberg: ['end', -16, 2],
    lindholmen: ['end', -16, -10],
    varvaderstorget: ['end', -14, 6],
    varmfrontsgatan: ['middle', 0, -18],
    wieselgrensplatsen: ['end', 0, 38],
    'hjalmar-brantingsplatsen': ['end', 20, -48],
    lundbystrand: ['middle', -4, -18],
    stenpiren: ['middle', 15, -19],
    jarntorget: ['end', -16, 14],
    brunnsparken: ['start', -20, -46],
    drottningtorget: ['start', 16, 6],
    vasaplatsen: ['end', 3, 26],
    linneplatsen: ['start', 18, 6],
    sahlgrenska: ['start', -28, 26],
    chalmers: ['start', -16, 26],
    korsvagen: ['start', -20, -22],
    'sankt-sigfrids-plan': ['start', 14, 12],
    olskrokstorget: ['start', 8, 26],
    'gamlestads-torg': ['end', -14, -12],
    'ostra-sjukhuset': ['start', 14, 14],
    'kortedala-torg': ['start', -12, -38],
    komettorget: ['end', -16, 10],
    hjallbo: ['middle', -28, -18],
    angered: ['start', 14, 6],
    molndal: ['start', 14, 6],
};

/** Names that are broken before their last word. */
const TWO_LINE_NAMES = [
    'axel-dahlstroms-torg',
    'hjalmar-brantingsplatsen',
    'kortedala-torg',
];

export function StationName({ station }: { station: Station }) {
    const [anchor, dx, dy] = NAME_PLACES[station.id] ?? ['start', 14, 6];
    const lines = TWO_LINE_NAMES.includes(station.id)
        ? station.name.split(/ (?=\S+$)/)
        : [station.name];

    return (
        <text
            y={station.y + dy}
            textAnchor={anchor}
            fontSize={16}
            fontWeight={500}
            strokeWidth={5}
            strokeLinejoin="round"
            paintOrder="stroke"
            data-station={station.id}
            className="fill-white stroke-game-navy"
        >
            {lines.map((line, index) => (
                <tspan key={line} x={station.x + dx} dy={index === 0 ? 0 : 18}>
                    {line}
                </tspan>
            ))}
        </text>
    );
}

/** Shows which two stations belong together, not a path between them. */
export function TripLine({ trip, map }: { trip: Trip; map: GameMap }) {
    const from = findStation(map, trip.from);
    const to = findStation(map, trip.to);

    return (
        <line
            x1={from.x}
            y1={from.y}
            x2={to.x}
            y2={to.y}
            strokeWidth={3}
            strokeDasharray="8 6"
            vectorEffect="non-scaling-stroke"
            className="stroke-game-sky"
        />
    );
}

/** Where a pin stands in the detail view when there is a name or a sign above its station, in pixels from the centre. */
const PIN_PLACES: Record<string, Point> = {
    saltholmen: { x: 0, y: PIN_DISTANCE },
    klippan: { x: 0, y: PIN_DISTANCE },
    varmfrontsgatan: { x: 0, y: PIN_DISTANCE },
    'kortedala-torg': { x: 0, y: PIN_DISTANCE },
    hjallbo: { x: 0, y: PIN_DISTANCE },
    angered: { x: 0, y: PIN_DISTANCE },
    lindholmen: { x: PIN_DISTANCE, y: 0 },
    'hjalmar-brantingsplatsen': { x: PIN_DISTANCE, y: 0 },
    jarntorget: { x: PIN_DISTANCE, y: 0 },
    'gamlestads-torg': { x: PIN_DISTANCE, y: 0 },
    lundbystrand: { x: -PIN_DISTANCE, y: 0 },
    stenpiren: { x: -PIN_DISTANCE, y: 0 },
    vasaplatsen: { x: -PIN_DISTANCE, y: 0 },
    linneplatsen: { x: -PIN_DISTANCE, y: 0 },
    chalmers: { x: -15, y: -15 },
    korsvagen: { x: 15, y: 15 },
    olskrokstorget: { x: 15, y: -15 },
};

const PIN_ABOVE: Point = { x: 0, y: -PIN_DISTANCE };

/** Where a pin may stand when its own place is taken, in pixels from the station, the nearest first and clockwise from above. */
const OTHER_PIN_PLACES: Point[] = [PIN_DISTANCE, 28, 36, 44, 52, 60].flatMap(
    (distance) =>
        Array.from({ length: 12 }, (_, hour) => ({
            x: distance * Math.sin((hour * Math.PI) / 6),
            y: -distance * Math.cos((hour * Math.PI) / 6),
        })),
);

type Pin = Point & { trip: Trip; letter: string; station: Station };

/** The middle of each pin, in pixels. No pin lies on another, or on one of the signs, as long as there is room near its station. */
function placedPins(
    trips: MarkedTrip[],
    { stations }: GameMap,
    /** The middle and the size of each owner's sign to keep free, in board units. */
    signs: (Point & { size: number })[],
    scale: number,
    isOverview: boolean,
): Pin[] {
    const placed: Pin[] = [];
    const least = PIN_SIZE / 2;
    const right = MAP.width * scale - least;
    const bottom = MAP.height * scale - least;

    for (const station of stations) {
        const pins = trips.filter(({ trip }) =>
            [trip.from, trip.to].includes(station.id),
        );
        const place = isOverview
            ? PIN_ABOVE
            : (PIN_PLACES[station.id] ?? PIN_ABOVE);

        pins.forEach(({ trip, letter }, index) => {
            // Several pins stand side by side, and beside a station they go outwards from it.
            const aside =
                place.x === 0
                    ? index - (pins.length - 1) / 2
                    : index * Math.sign(place.x);
            const wished = { x: place.x + aside * PIN_SIZE, y: place.y };
            const [first, ...others] = [wished, ...OTHER_PIN_PLACES].map(
                ({ x, y }) => ({
                    x: station.x * scale + x,
                    // Kept on the board at stations near its top or bottom edge.
                    y: Math.min(Math.max(station.y * scale + y, least), bottom),
                }),
            );
            const isFree = ({ x, y }: Point) =>
                x >= least &&
                x <= right &&
                placed.every(
                    (pin) => Math.hypot(pin.x - x, pin.y - y) > PIN_SIZE - 0.1,
                );

            const isClearOfSigns = ({ x, y }: Point) =>
                signs.every(
                    (sign) =>
                        Math.hypot(sign.x * scale - x, sign.y * scale - y) >=
                        (PIN_SIZE + sign.size * scale) / 2,
                );
            const free = [first, ...others].filter(isFree);

            placed.push({
                trip,
                letter,
                station,
                // With no room at all it covers a sign, and then another pin, but stays on the board.
                ...(free.find(isClearOfSigns) ??
                    free[0] ?? {
                        x: Math.min(Math.max(first.x, least), right),
                        y: first.y,
                    }),
            });
        });
    }

    return placed;
}

export function TripPins({
    trips,
    map,
    parallelShift,
    markers,
    scale,
    isOverview,
}: {
    trips: MarkedTrip[];
    map: GameMap;
    parallelShift: number;
    /** How large the owner's marker of each claimed route is, by route ID. */
    markers: Map<string, number>;
    scale: number;
    isOverview: boolean;
}) {
    // In the overview a pin that moved aside would stand on another station.
    const signs = isOverview
        ? []
        : [...markers].map(([routeId, size]) => ({
              ...badgePlace(
                  { route: findRoute(map, routeId), map, parallelShift },
                  isOverview,
              ),
              size,
          }));

    return placedPins(trips, map, signs, scale, isOverview).map(
        ({ trip, letter, station, x, y }) => {
            const back = { x: station.x * scale - x, y: station.y * scale - y };

            return (
                <g
                    key={`${trip.id} ${station.id}`}
                    transform={`scale(${1 / scale}) translate(${x} ${y})`}
                    className="text-game-navy"
                >
                    {/* So far away, it must show which station it belongs to. */}
                    {Math.hypot(back.x, back.y) > PIN_SIZE && (
                        <line
                            x2={back.x}
                            y2={back.y}
                            strokeWidth={2}
                            className="stroke-game-sky"
                        />
                    )}
                    <circle
                        r={PIN_SIZE / 2 - 1}
                        strokeWidth={2}
                        stroke="currentColor"
                        className="fill-game-sky"
                    />
                    <text
                        dy="0.35em"
                        textAnchor="middle"
                        fontSize={letter.length > 1 ? 12 : 14}
                        fontWeight={600}
                        fill="currentColor"
                    >
                        {letter}
                    </text>
                </g>
            );
        },
    );
}
