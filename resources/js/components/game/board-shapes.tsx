import { Flag } from 'lucide-react';
import type { ReactNode } from 'react';
import {
    PlayerMarker,
    TypeBadge,
    playerColor,
    typeColor,
} from '@/components/game/badges';
import { findStation, parallelSide, routeLine } from '@/lib/game';
import { LAND, PARKS, shapePath } from '@/lib/land';
import type { GameMap, Route, Station, Trip } from '@/types/game';

/** The space that a route leaves free at each station, in board units like everything here. */
const STATION_GAP = 12;

const CAR_GAP = 4;

/** Pins keep their size at every scale, so these are pixels. */
const PIN_SIZE = 24;
const PIN_LIFT = 20;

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

/** Proper names, the same in every language. */
export function AreaLabels() {
    return (
        <g aria-hidden fontSize={16} className="fill-game-on-navy-muted">
            <text x={250} y={446} textAnchor="middle" letterSpacing="0.05em">
                Göta älv
            </text>
            <text
                x={220}
                y={120}
                textAnchor="middle"
                fontWeight={600}
                letterSpacing="0.15em"
            >
                HISINGEN
            </text>
        </g>
    );
}

/** Turns the x axis along the route, with the first car at 0. */
function AlongRoute({
    route,
    map,
    parallelShift,
    children,
}: RouteProps & { children: (length: number) => ReactNode }) {
    const line = routeLine(route, map, parallelShift);

    return (
        <g
            transform={`translate(${line.x} ${line.y}) rotate(${line.angle}) translate(${STATION_GAP} 0)`}
        >
            {children(line.length - 2 * STATION_GAP)}
        </g>
    );
}

/** What lies behind a route: that it is selected, and that it was claimed since the last move. */
export function RouteMarks({
    isSelected,
    isNew,
    ...line
}: RouteProps & { isSelected: boolean; isNew: boolean }) {
    if (!isSelected && !isNew) {
        return null;
    }

    return (
        <AlongRoute {...line}>
            {(length) => (
                <>
                    {isSelected && (
                        <rect
                            y={-14}
                            width={length}
                            height={28}
                            rx={4}
                            className="fill-game-sky"
                        />
                    )}
                    {isNew && (
                        <rect
                            y={-12}
                            width={length}
                            height={24}
                            rx={4}
                            strokeWidth={2}
                            strokeDasharray="8 4"
                            className="fill-none stroke-game-sky"
                        />
                    )}
                </>
            )}
        </AlongRoute>
    );
}

export function RouteShape({
    isOverview,
    owner,
    isClosed,
    isClaimable,
    ...line
}: RouteProps & {
    isOverview: boolean;
    owner: number | undefined;
    isClosed: boolean;
    isClaimable: boolean;
}) {
    const { route } = line;

    return (
        <AlongRoute {...line}>
            {(length) => {
                if (owner !== undefined) {
                    return (
                        <rect
                            y={-8}
                            width={length}
                            height={16}
                            rx={4}
                            fill={playerColor(owner)}
                        />
                    );
                }

                if (isClosed) {
                    return (
                        <line
                            x2={length}
                            stroke={typeColor(null)}
                            strokeWidth={2}
                            strokeDasharray="6 6"
                        />
                    );
                }

                const height = isOverview ? 16 : 10;
                const carLength =
                    (length - CAR_GAP * (route.length - 1)) / route.length;

                return Array.from({ length: route.length }, (_, car) => (
                    <rect
                        key={car}
                        x={car * (carLength + CAR_GAP)}
                        y={-height / 2}
                        width={carLength}
                        height={height}
                        rx={2}
                        fill={typeColor(route.type)}
                        stroke={isClaimable ? 'white' : undefined}
                        strokeWidth={1.5}
                        vectorEffect="non-scaling-stroke"
                    />
                ));
            }}
        </AlongRoute>
    );
}

/** Badges that make room for a name, as a share of the route. The others stand in the middle, or at a third on parallel routes. */
const BADGE_PLACES: Record<string, number> = {
    'lundbystrand-hjalmar-brantingsplatsen': 0.66,
    'hjalmar-brantingsplatsen-brunnsparken-b': 0.52,
    'linneplatsen-vasaplatsen': 0.3,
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
}: RouteProps & {
    isOverview: boolean;
    owner: number | undefined;
    isClosed: boolean;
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

    return owner === undefined ? (
        <TypeBadge type={route.type} isOnBoard {...box} />
    ) : (
        <PlayerMarker seat={owner} {...box} />
    );
}

export function StationMark({
    station: { x, y },
    isSelected,
}: {
    station: Station;
    isSelected: boolean;
}) {
    return (
        <g transform={`translate(${x} ${y})`}>
            {isSelected && <circle r={17.5} className="fill-game-sky" />}
            <circle r={13.5} fill="white" />
            <circle r={12} className="fill-game-navy" />
            <circle r={9} fill="white" />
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

export function TripPins({
    trips,
    map,
    scale,
}: {
    trips: MarkedTrip[];
    map: GameMap;
    scale: number;
}) {
    return map.stations.map((station) => {
        const pins = trips.filter(({ trip }) =>
            [trip.from, trip.to].includes(station.id),
        );

        return pins.map(({ trip, letter }, index) => {
            const x =
                station.x * scale + (index - (pins.length - 1) / 2) * PIN_SIZE;
            // Kept on the board at stations near its top edge.
            const y = Math.max(station.y * scale - PIN_LIFT, PIN_SIZE / 2);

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
