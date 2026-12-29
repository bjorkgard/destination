import type { MouseEvent, SVGProps } from 'react';
import { SHADE_FADE, shadeTime } from '@/components/table/marks';
import { TableSurface } from '@/components/table/table-surface';
import { t } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import {
    NAME_LINE,
    cityPictures,
    edgeNamePlaces,
    isClose,
    pressedCities,
} from '../lib/city-picture';
import type { CityPicture, FeverPlace } from '../lib/city-picture';
import {
    MAP,
    labelScale,
    linkPaths,
    nameLines,
    namePlace,
} from '../lib/map-view';
import { cityName } from '../lib/names';
import { FEVERS } from '../types';
import type { City, Link, Match, Table, WorldMap as CityMap } from '../types';
import { FeverShape, feverColor } from './fever';
import { Pawn } from './pawn';
import type { MapView } from './use-map-view';

/** How far outside the city its white line runs, in pixels. */
const MARK_GAP = 2.5;

/** Why a city is marked on the map. */
type Mark = 'free' | 'card' | 'protected';

/** The white line of each mark. Without anything it is whole. */
const LINES: Partial<Record<string, SVGProps<SVGRectElement>>> = {
    card: { strokeDasharray: '4 3' },
    // Round ends on nothing are dots.
    protected: {
        strokeDasharray: '0 4.5',
        strokeLinecap: 'round',
        strokeWidth: 2.75,
    },
};

/** The land round a city and along a land link, in board units, until T61 draws the real one. */
const LAND = { radius: 62, band: 88 };

/** A city that is picked, and the one that the pawn would leave for it. Null when it cannot go there. */
export type PickedCity = { cityId: string; from: string | null };

type DrawingProps = {
    table: Table;
    /** Pixels for each board unit. */
    scale: number;
    /** Where the pawn can go: for free, or with the card of the city. Or what the Quarantine Specialist protects. */
    marks: Map<string, Mark>;
    picked: PickedCity | null;
    /** The lamp is down on a choice. */
    isShaded: boolean;
};

/** The board: the map in a window that scrolls. One stop for Tab, and the arrow keys move the picture. */
export function WorldMap({
    view: { scroller, scale, space, isScrollable },
    onPress,
    ...drawing
}: Omit<DrawingProps, 'scale'> & {
    view: MapView;
    /** The cities that the press may mean. None is a press beside them all. */
    onPress: (cityIds: string[]) => void;
}) {
    const { map, match } = drawing.table;

    function handleClick({ currentTarget, clientX, clientY }: MouseEvent) {
        const { x, y } = currentTarget
            .querySelector('svg[data-map]')!
            .getBoundingClientRect();

        onPress(
            pressedCities(
                map,
                { x: (clientX - x) / scale, y: (clientY - y) / scale },
                scale,
            ),
        );
    }

    return (
        <TableSurface
            material="felt"
            // A picture with its own colours, whose contrast is checked.
            className="h-full rounded-none bg-none! forced-color-adjust-none four-fevers-side:rounded-piece four-fevers-tablet-low:rounded-piece four-fevers-tablet:rounded-piece four-fevers-wide:rounded-piece"
        >
            <div
                ref={scroller}
                role="region"
                aria-label={t('Map. Use the arrow keys to move.')}
                tabIndex={0}
                onClick={handleClick}
                className={cn(
                    // The tracks lie on both sides of it in the widest layout.
                    'absolute inset-0 flex touch-manipulation scheme-dark outline-none focus-visible:ring-[3px] focus-visible:ring-white focus-visible:ring-inset four-fevers-wide:min-[1435px]:inset-x-15',
                    isScrollable ? 'overflow-auto' : 'overflow-hidden',
                )}
            >
                {scale > 0 && (
                    <div
                        className="relative mx-auto shrink-0"
                        style={{
                            marginTop: space.above,
                            marginBottom: space.below,
                            width: MAP.width * scale,
                            height: MAP.height * scale,
                        }}
                    >
                        <Land map={map} fevers={match.fevers} />
                        <svg
                            data-map=""
                            role="img"
                            aria-label={t(
                                'Map of the world. The button Cities has every city in a list.',
                            )}
                            className="relative size-full overflow-visible select-none"
                        >
                            <MapDrawing {...drawing} scale={scale} />
                        </svg>
                    </div>
                )}
            </div>
        </TableSurface>
    );
}

/** The ground in the tint of each region's fever. It lies under the lamp of its surface, whose layers are at -z-1. */
function Land({
    map: { cities, links },
    fevers,
}: {
    map: CityMap;
    fevers: Match['fevers'];
}) {
    const cityOf = (id: string) => cities.find((city) => city.id === id)!;

    return (
        <svg
            viewBox={`0 0 ${MAP.width} ${MAP.height}`}
            aria-hidden
            className="pointer-events-none absolute inset-0 -z-2 size-full overflow-visible contrast-more:hidden"
        >
            {FEVERS.map((fever) => {
                const color = `var(--color-land-${fever})`;
                const isHere = ({ region }: City) => fevers[region] === fever;

                return (
                    <g key={fever} stroke={color} strokeWidth={LAND.band}>
                        {cities.filter(isHere).map(({ id, x, y }) => (
                            <circle
                                key={id}
                                cx={x}
                                cy={y}
                                r={LAND.radius}
                                fill={color}
                                stroke="none"
                            />
                        ))}
                        {links
                            .map(({ from, to, kind }) => ({
                                kind,
                                from: cityOf(from),
                                to: cityOf(to),
                            }))
                            .filter(
                                ({ kind, from, to }) =>
                                    kind === 'land' &&
                                    from.region === to.region &&
                                    isHere(from),
                            )
                            .map(({ from, to }) => (
                                <line
                                    key={`${from.id} ${to.id}`}
                                    x1={from.x}
                                    y1={from.y}
                                    x2={to.x}
                                    y2={to.y}
                                />
                            ))}
                    </g>
                );
            })}
        </svg>
    );
}

/**
 * All that lies on the ground, in pixels. The order decides what the shade covers: the picked city, the one that the
 * pawn leaves, the way between them and all names stay clear.
 */
export function MapDrawing({
    table,
    scale,
    marks,
    picked,
    isShaded,
}: DrawingProps) {
    const { map } = table;
    const pictures = cityPictures(table, scale);
    const clear = map.cities.filter(
        ({ id }) => id === picked?.cityId || id === picked?.from,
    );
    const others = map.cities.filter((city) => !clear.includes(city));
    const namedScale = labelScale(scale);
    const draw = (city: City) => (
        <CityMark
            key={city.id}
            city={city}
            scale={scale}
            picture={pictures.get(city.id)!}
            mark={
                picked === null
                    ? marks.get(city.id)
                    : city.id === picked.cityId
                      ? 'picked'
                      : undefined
            }
        />
    );

    return (
        <>
            <g
                transform={`scale(${scale})`}
                strokeWidth={scale < 0.5 ? 1.3 : 2}
                className="fill-none stroke-board-line"
            >
                {map.links.map((link) => (
                    <path
                        key={`${link.from} ${link.to}`}
                        data-link={`${link.from} ${link.to}`}
                        d={linkPaths(link, map).join('')}
                        vectorEffect="non-scaling-stroke"
                        strokeDasharray={
                            link.kind === 'sea'
                                ? scale < 0.5
                                    ? '3 3'
                                    : '7 5'
                                : undefined
                        }
                    />
                ))}
            </g>
            {others.map(draw)}
            {/* Far outside the map too, because the board is often higher than it. */}
            <rect
                x={-2000}
                y={-2000}
                width={6000}
                height={6000}
                className={cn(
                    'pointer-events-none fill-shade-down',
                    SHADE_FADE,
                    !isShaded && 'opacity-0',
                )}
                style={shadeTime(isShaded)}
            />
            {picked !== null && picked.from !== null && (
                <path
                    data-way=""
                    d={wayPath(picked.from, picked.cityId, map)}
                    transform={`scale(${scale})`}
                    vectorEffect="non-scaling-stroke"
                    strokeWidth={3}
                    className="fill-none stroke-white"
                />
            )}
            {clear.map(draw)}
            <g
                data-layer="names"
                fontSize={12}
                fontWeight={600}
                strokeWidth={3.5}
                strokeLinejoin="round"
                className="fill-on-board stroke-felt [paint-order:stroke]"
            >
                {(namedScale === null ? clear : map.cities).map((city) => (
                    <CityName
                        key={city.id}
                        city={city}
                        scale={scale}
                        picture={pictures.get(city.id)!}
                    />
                ))}
                {namedScale !== null && <EdgeNames map={map} scale={scale} />}
            </g>
        </>
    );
}

/** Along the link between two cities, or straight for a flight. Vehicles and arcs come with T64. */
function wayPath(from: string, to: string, map: CityMap): string {
    const link: Link = map.links.find(
        (one) =>
            (one.from === from && one.to === to) ||
            (one.from === to && one.to === from),
    ) ?? { from, to, kind: 'land', curve: null, edges: null };

    return linkPaths(link, map).join('');
}

function CityMark({
    city: { id, x, y },
    scale,
    picture,
    mark,
}: {
    city: City;
    scale: number;
    picture: CityPicture;
    mark: Mark | 'picked' | undefined;
}) {
    const { places, box, pawns, station, pawnSize } = picture;
    const [width, height] = [box.right - box.left, box.bottom - box.top];

    return (
        <g
            data-lamp={`city-${id}`}
            transform={`translate(${x * scale} ${y * scale})`}
        >
            {places.length === 0 ? (
                <circle
                    r={width / 2}
                    strokeWidth={2}
                    className="fill-white stroke-felt"
                />
            ) : (
                // A ground of its own, so that no link runs through the pieces. More than one fever also has an edge.
                <rect
                    x={box.left}
                    y={box.top}
                    width={width}
                    height={height}
                    rx={3}
                    className={cn(
                        'fill-felt',
                        places.length > 1 && 'stroke-board-line',
                    )}
                />
            )}
            {places.map((place) => (
                <Pieces
                    key={place.fever}
                    place={place}
                    isAlone={places.length === 1}
                    isNear={isClose(scale)}
                />
            ))}
            {mark && (
                <g data-mark={mark} className="fill-none">
                    {(['dark', 'white'] as const).map((line) => (
                        <rect
                            key={line}
                            x={box.left - MARK_GAP - 1}
                            y={box.top - MARK_GAP - 1}
                            width={width + 2 * MARK_GAP + 2}
                            height={height + 2 * MARK_GAP + 2}
                            rx={5}
                            strokeWidth={line === 'dark' ? 4 : 2}
                            {...(line === 'white' && LINES[mark])}
                            className={
                                line === 'dark' ? 'stroke-felt' : 'stroke-white'
                            }
                        />
                    ))}
                </g>
            )}
            {pawns.map(({ seat, ...at }) => (
                <Pawn
                    key={seat}
                    seat={seat}
                    data-pawn={seat}
                    x={at.x - pawnSize / 2}
                    y={at.y - pawnSize / 2}
                    width={pawnSize}
                    height={pawnSize}
                />
            ))}
            {station && (
                <Station
                    x={station.x - pawnSize / 2}
                    y={station.y - pawnSize / 2}
                    size={pawnSize}
                />
            )}
        </g>
    );
}

/** The pieces of one fever: each of them from close, and one shape with the number in the whole map. */
function Pieces({
    place,
    isAlone,
    isNear,
}: {
    place: FeverPlace;
    isAlone: boolean;
    isNear: boolean;
}) {
    const { fever, count, x, y, width, height, isFull } = place;
    const color = feverColor(fever);

    return (
        <g transform={`translate(${x} ${y})`} style={{ color }}>
            {isFull && (
                <rect
                    data-full=""
                    x={-width / 2}
                    y={-height / 2}
                    width={width}
                    height={height}
                    rx={2}
                    fill="currentColor"
                />
            )}
            {isNear ? (
                spots(count, isAlone).map((spot) => (
                    <Shape
                        key={`${spot.x} ${spot.y}`}
                        place={place}
                        {...spot}
                        size={isAlone ? 15 : 12}
                    />
                ))
            ) : isAlone ? (
                <>
                    <Shape place={place} x={0} y={0} size={width} />
                    <Count
                        x={0}
                        size={(12 * width) / 22}
                        // The outline keeps it apart from the shape, also in the open ring of static.
                        className={cn(
                            '[paint-order:stroke]',
                            isFull
                                ? 'fill-current stroke-key'
                                : 'fill-on-board stroke-felt',
                        )}
                    >
                        {count}
                    </Count>
                </>
            ) : (
                <>
                    <Shape
                        place={place}
                        x={-width / 4}
                        y={0}
                        size={width / 2}
                    />
                    <Count
                        x={width / 4}
                        size={(12 * width) / 14.5}
                        className={isFull ? 'fill-key' : 'fill-on-board'}
                    >
                        {count}
                    </Count>
                </>
            )}
        </g>
    );
}

function Shape({
    place: { fever, isFull },
    x,
    y,
    size,
}: {
    place: FeverPlace;
    x: number;
    y: number;
    size: number;
}) {
    return (
        <FeverShape
            fever={fever}
            x={x - size / 2}
            y={y - size / 2}
            width={size}
            height={size}
            className={cn('size-auto', isFull && 'text-key')}
        />
    );
}

function Count({
    x,
    size,
    className,
    children,
}: {
    x: number;
    size: number;
    className: string;
    children: number;
}) {
    return (
        <text
            x={x}
            dy="0.35em"
            textAnchor="middle"
            fontSize={size}
            fontWeight={700}
            strokeWidth={3}
            className={className}
        >
            {children}
        </text>
    );
}

/** Where up to three pieces of one fever lie. */
function spots(count: number, isAlone: boolean): { x: number; y: number }[] {
    const [aside, down] = isAlone ? [8, 7] : [6.5, 5.5];

    return [
        [{ x: 0, y: 0 }],
        [
            { x: -aside, y: 0 },
            { x: aside, y: 0 },
        ],
        [
            { x: 0, y: -down },
            { x: -aside, y: down },
            { x: aside, y: down },
        ],
    ][count - 1];
}

/** A white house with a dark door. */
function Station({ x, y, size }: { x: number; y: number; size: number }) {
    return (
        <svg
            data-station=""
            viewBox="0 0 24 24"
            x={x}
            y={y}
            width={size}
            height={size}
            className="overflow-visible"
        >
            <path
                d="M12 1L23 11H20V23H4V11H1Z"
                strokeWidth={2.5}
                strokeLinejoin="round"
                className="fill-white stroke-key"
            />
            <path d="M9 14H15V23H9Z" className="fill-key" />
        </svg>
    );
}

/** The name outside all that the city shows. The browser knows its width, so the push along its side is a share of that. */
function CityName({
    city,
    scale,
    picture: { box, whole },
}: {
    city: City;
    scale: number;
    picture: CityPicture;
}) {
    // Without room for all names, a picked city has its name as on the smallest map with names.
    const label = city.labels[labelScale(scale) ?? '0.55'];
    const lines = nameLines(cityName(city), label);
    const { left, top } = namePlace(label, label.free ? box : whole, {
        width: 0,
        height: lines.length * NAME_LINE,
    });
    const isPushedAside = label.side === 'n' || label.side === 's';
    const x = city.x * scale + left;

    return (
        <text
            data-name={city.id}
            x={x}
            // The middle of its first line.
            y={city.y * scale + top + NAME_LINE / 2}
            textAnchor={
                isPushedAside ? 'middle' : label.side === 'w' ? 'end' : 'start'
            }
            style={
                isPushedAside
                    ? {
                          transformBox: 'fill-box',
                          transform: `translateX(${(0.5 - label.push) * 100}%)`,
                      }
                    : undefined
            }
        >
            {lines.map((line, index) => (
                <tspan key={line} x={x} dy={index === 0 ? '0.33em' : NAME_LINE}>
                    {line}
                </tspan>
            ))}
        </text>
    );
}

/** The city at the other end, where a link leaves the map. */
function EdgeNames({ map, scale }: { map: CityMap; scale: number }) {
    return edgeNamePlaces(map, scale).map(({ cityId, side, middle }) => {
        const name = cityName(map.cities.find(({ id }) => id === cityId)!);
        const isLeft = side === 'left';

        return (
            <text
                key={`${side} ${middle}`}
                data-edge={cityId}
                x={isLeft ? 2 : MAP.width * scale - 2}
                y={middle}
                dy="0.33em"
                textAnchor={isLeft ? 'start' : 'end'}
            >
                {isLeft ? `‹ ${name}` : `${name} ›`}
            </text>
        );
    });
}
