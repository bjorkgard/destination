import { Flag } from 'lucide-react';
import type { SVGProps } from 'react';
import {
    PlayerMarker,
    TypeBadge,
    isRoundBadge,
    playerColor,
    typeColor,
} from '@/components/game/badges';
import { SHADE_FADE, shadeTime } from '@/components/table/marks';
import { findStation, parallelSide, routeLine } from '@/lib/game';
import { LAND, PARKS, shapePath } from '@/lib/land';
import { cn } from '@/lib/utils';
import type { Point } from '@/lib/game';
import type { GameMap, Route, Station, Trip } from '@/types/game';

/** The space that a route leaves free at each station, in board units like everything here. */
const STATION_GAP = 12;

const CAR_GAP = 4;

/** Pins keep their size at every scale, so these are pixels. */
const PIN_SIZE = 24;
const PIN_DISTANCE = 20;

export type MarkedTrip = {
    trip: Trip;
    /** Null shows a flag. */
    letter: string | null;
    hasLine: boolean;
};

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

/** How wide a free route is in the overview. */
const OVERVIEW_WIDTH = 12;

/** How wide a claimed route is. */
const CLAIMED_WIDTH = 16;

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

/** The mark of a route claimed since your last move. It goes under all routes, or it would cover a parallel one. */
export function LastMoveMark({ route, map, parallelShift }: RouteProps) {
    const line = routeLine(route, map, parallelShift);

    return (
        <g data-last-move={route.id} transform={routeTransform(line)}>
            <BedMark bed={bedOf(line, CLAIMED_WIDTH)} isDashed />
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
                {...bedOf(line, OVERVIEW_WIDTH)}
                strokeWidth={7}
                className="fill-none stroke-white"
            />
        </g>
    );
}

/** A route as steps on one dark bed, its marks round the bed, and a text for the mouse. */
export function RouteShape({
    route,
    map,
    parallelShift,
    hoverText,
    isOverview,
    owner,
    isClosed,
    isClaimable,
    isSelected,
}: RouteProps & {
    hoverText: string;
    isOverview: boolean;
    owner: number | undefined;
    isClosed: boolean;
    isClaimable: boolean;
    isSelected: boolean;
}) {
    const line = routeLine(route, map, parallelShift);
    const height =
        owner !== undefined ? CLAIMED_WIDTH : isOverview ? OVERVIEW_WIDTH : 10;
    const bed = bedOf(line, height);
    const length = bed.width;
    const stepLength = (length - CAR_GAP * (route.length - 1)) / route.length;

    return (
        <g data-route={route.id} transform={routeTransform(line)}>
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
            {owner !== undefined && (
                <rect
                    y={-height / 2}
                    width={length}
                    height={height}
                    rx={4}
                    fill={playerColor(owner)}
                />
            )}
            {owner === undefined &&
                !isClosed &&
                Array.from({ length: route.length }, (_, step) => (
                    <rect
                        key={step}
                        x={step * (stepLength + CAR_GAP)}
                        y={-height / 2}
                        width={stepLength}
                        height={height}
                        rx={2}
                        fill={typeColor(route.type)}
                        stroke={
                            isClaimable && !isOverview ? 'white' : undefined
                        }
                        strokeWidth={1.5}
                        vectorEffect="non-scaling-stroke"
                    />
                ))}
        </g>
    );
}

/** Badges that make room for a name, as a share of the route. The others stand in the middle, or at a third on parallel routes. */
const BADGE_PLACES: Record<string, number> = {
    'lundbystrand-hjalmar-brantingsplatsen': 0.62,
    'hjalmar-brantingsplatsen-brunnsparken-b': 0.52,
    'linneplatsen-vasaplatsen': 0.36,
    'brunnsparken-drottningtorget-a': 0.38,
    'brunnsparken-drottningtorget-b': 0.62,
    'jarntorget-brunnsparken-a': 0.45,
};

/** The type of an open route, or the owner of a claimed one. */
export function RouteBadge({
    route,
    map,
    parallelShift,
    isOverview,
    owner,
    isClosed,
    isShaded,
}: RouteProps & {
    isOverview: boolean;
    owner: number | undefined;
    isClosed: boolean;
    isShaded: boolean;
}) {
    if (isClosed || (isOverview && owner === undefined)) {
        return null;
    }

    const line = routeLine(route, map, parallelShift);
    const side = parallelSide(route);
    const place = side === 0 ? 1 / 2 : side < 0 ? 1 / 3 : 2 / 3;
    // The overview has no names to make room for.
    const along =
        line.length * (isOverview ? place : (BADGE_PLACES[route.id] ?? place));
    const angle = (line.angle * Math.PI) / 180;
    const size = owner === undefined ? 22 : isOverview ? 32 : 24;
    const box = {
        x: line.x + along * Math.cos(angle) - size / 2,
        y: line.y + along * Math.sin(angle) - size / 2,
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
            <circle r={13.5} fill="white" />
            <circle r={12} className="fill-game-navy" />
            <circle r={9} fill="white" />
            <Shade
                isShaded={isShaded}
                x={-13.5}
                y={-13.5}
                width={27}
                height={27}
                rx={13.5}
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

export function TripPins({
    trips,
    map,
    scale,
    isOverview,
}: {
    trips: MarkedTrip[];
    map: GameMap;
    scale: number;
    isOverview: boolean;
}) {
    return map.stations.map((station) => {
        const pins = trips.filter(({ trip }) =>
            [trip.from, trip.to].includes(station.id),
        );

        const place = isOverview
            ? PIN_ABOVE
            : (PIN_PLACES[station.id] ?? PIN_ABOVE);

        return pins.map(({ trip, letter }, index) => {
            // Several pins stand side by side, and beside a station they go outwards from it.
            const aside =
                place.x === 0
                    ? index - (pins.length - 1) / 2
                    : index * Math.sign(place.x);
            const x = station.x * scale + place.x + aside * PIN_SIZE;
            // Kept on the board at stations near its top edge.
            const y = Math.max(station.y * scale + place.y, PIN_SIZE / 2);

            return (
                <g
                    key={trip.id}
                    transform={`scale(${1 / scale}) translate(${x} ${y})`}
                    className="text-game-navy"
                >
                    <circle
                        r={PIN_SIZE / 2 - 1}
                        strokeWidth={2}
                        stroke="currentColor"
                        className="fill-game-sky"
                    />
                    {letter === null ? (
                        <Flag x={-7} y={-7} size={14} />
                    ) : (
                        <text
                            dy="0.35em"
                            textAnchor="middle"
                            fontSize={14}
                            fontWeight={600}
                            fill="currentColor"
                        >
                            {letter}
                        </text>
                    )}
                </g>
            );
        });
    });
}
