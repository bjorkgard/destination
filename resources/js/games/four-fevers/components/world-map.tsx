import { useRef } from 'react';
import type { MouseEvent, ReactNode, SVGProps } from 'react';
import { SHADE_FADE, shadeTime } from '@/components/table/marks';
import { TableSurface } from '@/components/table/table-surface';
import { t } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import {
    NAME_LINE,
    RING,
    cityPictures,
    edgeNamePlaces,
    pressedCities,
} from '../lib/city-picture';
import type {
    CityPicture,
    CountPlace,
    PlacedObject,
} from '../lib/city-picture';
import { MAP, linkPaths, namePlace, showsNames } from '../lib/map-view';
import type { Box, Point } from '../lib/map-view';
import { cityName } from '../lib/names';
import type { City, Fever, Link, Table, WorldMap as CityMap } from '../types';
import type { News } from '../use-match';
import { FeverShape, feverColor } from './fever';
import { Pawn } from './pawn';
import { ObjectArt, useSheetPicture } from './piece-art';
import type { MapView } from './use-map-view';
import { usePieceMoves } from './use-piece-moves';
import type { Leaving } from './use-piece-moves';
import { WorldGround } from './world-ground';

/** Why a city is marked on the map. */
type Mark = 'free' | 'card' | 'protected';

/** The line of each ring over its dark one. Without anything it is whole and white. */
const LINES: Partial<Record<string, SVGProps<SVGEllipseElement>>> = {
    card: { strokeDasharray: '5 4' },
    // Round ends on nothing are dots.
    protected: {
        strokeDasharray: '0 5',
        strokeLinecap: 'round',
        strokeWidth: 3,
    },
    picked: { className: 'stroke-(--color-picked)' },
};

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
    /** The address of the picture that the objects are cut out of. Null while flat symbols stand in for them. */
    picture: string | null;
    /** The pieces that dissolve. */
    leaving?: Leaving | null;
};

/** The board: the map in a window that scrolls. One stop for Tab, and the arrow keys move the picture. */
export function WorldMap({
    view: { scroller, scale, space, isScrollable },
    news,
    onPress,
    ...drawing
}: Omit<DrawingProps, 'scale' | 'picture' | 'leaving'> & {
    view: MapView;
    /** What led to this position. Null when nothing is to move. */
    news: News | null;
    /** The cities that the press may mean. None is a press beside them all. */
    onPress: (cityIds: string[]) => void;
}) {
    const { map, match } = drawing.table;
    const picture = useSheetPicture(map.sheet);
    const board = useRef<SVGSVGElement>(null);
    const leaving = usePieceMoves(board, news, match, scale);

    function handleClick({ currentTarget, clientX, clientY }: MouseEvent) {
        const { x, y } = currentTarget
            .querySelector('svg[data-map]')!
            .getBoundingClientRect();

        onPress(
            pressedCities(
                drawing.table,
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
                        <WorldGround
                            map={map}
                            fevers={match.fevers}
                            scale={scale}
                        />
                        <svg
                            ref={board}
                            data-map=""
                            role="img"
                            aria-label={t(
                                'Map of the world. The button Cities has every city in a list.',
                            )}
                            className="relative size-full overflow-visible select-none"
                        >
                            <MapDrawing
                                {...drawing}
                                scale={scale}
                                picture={picture}
                                leaving={leaving}
                            />
                        </svg>
                    </div>
                )}
            </div>
        </TableSurface>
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
    picture,
    leaving = null,
}: DrawingProps) {
    const { map } = table;
    const pictures = cityPictures(table, scale);
    const clear = map.cities.filter(
        ({ id }) => id === picked?.cityId || id === picked?.from,
    );
    const others = map.cities.filter((city) => !clear.includes(city));
    const hasNames = showsNames(scale);
    const objectsOf = {
        map,
        scale,
        pictures,
        picture,
        left: leaving && whatLeft(table, leaving, pictures, scale),
        marks: picked === null ? marks : new Map([[picked.cityId, 'picked']]),
    };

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
            {/* What the lamp measures: as much of the board for each city, whatever is in it. */}
            {map.cities.map(({ id, x, y }) => (
                <rect
                    key={id}
                    data-lamp={`city-${id}`}
                    x={(x + RING.x - RING.across) * scale}
                    y={(y + RING.y - RING.down) * scale}
                    width={2 * RING.across * scale}
                    height={2 * RING.down * scale}
                    className="fill-none"
                />
            ))}
            <CityLayers cities={others} {...objectsOf} />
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
            <CityLayers cities={clear} {...objectsOf} />
            <g
                data-layer="names"
                fontSize={12}
                fontWeight={600}
                strokeWidth={3.5}
                strokeLinejoin="round"
                className="fill-on-board stroke-felt [paint-order:stroke]"
            >
                {(hasNames ? map.cities : clear).map((city) => (
                    <CityName
                        key={city.id}
                        city={city}
                        scale={scale}
                        picture={pictures.get(city.id)!}
                    />
                ))}
                {hasNames && <EdgeNames map={map} scale={scale} />}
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

/** What dissolves in each city, as it stood there. */
function whatLeft(
    { map }: Table,
    { before, pieces }: Leaving,
    now: Map<string, CityPicture>,
    scale: number,
): Map<string, Pick<CityPicture, 'grounds' | 'objects'>> {
    const earlier = cityPictures({ match: before, map }, scale);

    return new Map(
        [...new Set(pieces.map(({ cityId }) => cityId))].map((cityId) => {
            const { grounds, objects } = earlier.get(cityId)!;
            const gone = pieces.filter((piece) => piece.cityId === cityId);

            return [
                cityId,
                {
                    grounds: grounds.filter(
                        ({ kind }) =>
                            gone.some(({ fever }) => fever === kind) &&
                            !now
                                .get(cityId)!
                                .grounds.some((ground) => ground.kind === kind),
                    ),
                    objects: gone.flatMap(({ fever, left }) =>
                        objects
                            .filter(({ kind }) => kind === fever)
                            .slice(0, left),
                    ),
                },
            ];
        }),
    );
}

/**
 * What stands in these cities, one layer over all of them after another, so that no shadow, ground or ring covers what
 * stands in another city.
 */
function CityLayers({
    cities,
    map,
    scale,
    pictures,
    picture,
    left,
    marks,
}: {
    cities: City[];
    map: CityMap;
    scale: number;
    pictures: Map<string, CityPicture>;
    picture: string | null;
    left: ReturnType<typeof whatLeft> | null;
    marks: Map<string, string>;
}) {
    const fromTheBack = cities.toSorted((a, b) => a.y - b.y);
    const layer = (
        name: string,
        draw: (city: CityPicture, id: string) => ReactNode[],
    ) => (
        <g data-layer={name}>
            {fromTheBack.map(({ id, x, y }) => {
                const inside = draw(pictures.get(id)!, id);

                return (
                    inside.some(Boolean) && (
                        <g
                            key={id}
                            data-city={id}
                            transform={`translate(${x * scale} ${y * scale})`}
                        >
                            {inside}
                        </g>
                    )
                );
            })}
        </g>
    );
    const shadow = (object: PlacedObject) =>
        picture !== null && (
            <ObjectArt
                key={object.name}
                picture={picture}
                sheet={map.sheet}
                object={object}
                part="shadow"
            />
        );
    const shadowsLeft = picture === null ? null : left;
    const ground = (object: PlacedObject) =>
        picture === null ? (
            <FlatGround object={object} />
        ) : (
            <ObjectArt picture={picture} sheet={map.sheet} object={object} />
        );
    const thing = (object: PlacedObject) =>
        picture === null ? (
            <FlatThing object={object} />
        ) : (
            <ObjectArt picture={picture} sheet={map.sheet} object={object} />
        );
    /** Broken ground that goes clear, or its shadow. */
    const fading = (
        grounds: PlacedObject[] = [],
        drawing: (object: PlacedObject) => ReactNode,
    ) =>
        grounds.map((object) => (
            <g
                key={`left ${object.name}`}
                aria-hidden
                className="pointer-events-none"
            >
                <g data-leaving="fades" opacity={0}>
                    {drawing(object)}
                </g>
            </g>
        ));

    return (
        <>
            {layer('ground-shadows', ({ grounds }, id) => [
                ...fading(shadowsLeft?.get(id)?.grounds, shadow),
                ...grounds.map(shadow),
            ])}
            {layer('grounds', ({ grounds }, id) => [
                ...fading(left?.get(id)?.grounds, ground),
                ...grounds.map((object) => (
                    <g key={object.name} data-full={object.kind}>
                        {ground(object)}
                    </g>
                )),
            ])}
            {layer('rings', ({ objects }, id) => [
                marks.has(id) && (
                    <Ring key="ring" mark={marks.get(id)!} scale={scale} />
                ),
                objects.length === 0 && (
                    <circle
                        key="dot"
                        r={4}
                        strokeWidth={2}
                        className="fill-white stroke-felt"
                    />
                ),
            ])}
            {layer('shadows', ({ objects }, id) => [
                // The groups are there without the picture too, so that a shadow grows on when that comes.
                ...objects.map((object, index) => (
                    <g
                        key={index}
                        transform={`translate(${object.x} ${object.y})`}
                    >
                        <g data-shadow={object.kind}>
                            {shadow({ ...object, x: 0, y: 0 })}
                        </g>
                    </g>
                )),
                ...(shadowsLeft?.get(id)?.objects ?? []).map(
                    (object, index) => (
                        <Shrinking key={`left ${index}`} around={object}>
                            {shadow(object)}
                        </Shrinking>
                    ),
                ),
            ])}
            {layer('objects', ({ objects }, id) => [
                ...objects.map((object, index) => (
                    // Each thing that can drop has a group of its own.
                    <g key={index} {...markOf(object)}>
                        {thing(object)}
                    </g>
                )),
                ...(left?.get(id)?.objects ?? []).map((object, index) => (
                    <Shrinking
                        key={`left ${index}`}
                        around={middleOf(object.body)}
                    >
                        {thing(object)}
                        {object.number && <Count number={object.number} />}
                    </Shrinking>
                )),
            ])}
            {layer('numbers', ({ objects }) =>
                objects.map(
                    ({ name, kind, number }) =>
                        number && (
                            <Count key={name} number={number} kind={kind} />
                        ),
                ),
            )}
        </>
    );
}

/** What the movement and the tests find an object by. */
function markOf({ kind, which }: PlacedObject): Record<string, unknown> {
    return kind === 'pawn'
        ? { 'data-pawn': which }
        : kind === 'station'
          ? { 'data-station': '' }
          : { 'data-piece': kind };
}

/** Round what stands in the city, on the board, with a dark line under it. */
function Ring({ mark, scale }: { mark: string; scale: number }) {
    const width = scale < 0.5 ? 2 : 2.5;
    const ellipse = {
        cx: RING.x * scale,
        cy: RING.y * scale,
        rx: RING.across * scale,
        ry: RING.down * scale,
    };

    return (
        <g data-mark={mark} className="fill-none">
            <ellipse
                {...ellipse}
                strokeWidth={width + 2}
                className="stroke-felt"
            />
            <ellipse
                {...ellipse}
                strokeWidth={width}
                className="stroke-white"
                {...LINES[mark]}
            />
        </g>
    );
}

const middleOf = ({ left, right, top, bottom }: Box): Point => ({
    x: (left + right) / 2,
    y: (top + bottom) / 2,
});

/** What dissolves, over all of its layer that the city has now. Only its movement shows it, so it can leave nothing behind. */
function Shrinking({
    around: { x, y },
    children,
}: {
    around: Point;
    children: ReactNode;
}) {
    return (
        <g
            aria-hidden
            className="pointer-events-none"
            transform={`translate(${x} ${y})`}
        >
            {/* It shrinks around 0 0. A fill-box would hold all of the picture that it is cut out of. */}
            <g data-leaving="shrinks" opacity={0}>
                <g transform={`translate(${-x} ${-y})`}>{children}</g>
            </g>
        </g>
    );
}

/** The flat symbol of an object, in the middle of its place. The dark line keeps it apart from the map. */
function FlatThing({
    object: {
        kind,
        which,
        body: { left, right, top, bottom },
    },
}: {
    object: PlacedObject;
}) {
    const size = Math.min(right - left, bottom - top);
    const place = {
        x: (left + right - size) / 2,
        y: (top + bottom - size) / 2,
        width: size,
        height: size,
    };

    switch (kind) {
        case 'pawn':
            return <Pawn seat={which} {...place} />;
        case 'station':
            return <Station {...place} />;
        default:
            return (
                <FeverShape
                    fever={kind}
                    {...place}
                    strokeWidth={2.5}
                    className="size-auto overflow-visible stroke-felt [paint-order:stroke]"
                    style={{ color: feverColor(kind) }}
                />
            );
    }
}

/** Under three pieces of a fever. */
function FlatGround({
    object: {
        kind,
        body: { left, right, top, bottom },
    },
}: {
    object: PlacedObject;
}) {
    return (
        <ellipse
            cx={(left + right) / 2}
            cy={(top + bottom) / 2}
            rx={(right - left) / 2}
            ry={(bottom - top) / 2}
            strokeWidth={1.5}
            stroke={feverColor(kind as Fever)}
            className="fill-felt"
        />
    );
}

function Count({
    number: { count, x, y, size },
    kind,
}: {
    number: CountPlace;
    /** What the movement finds it by. Without it the number belongs to something that leaves. */
    kind?: string;
}) {
    return (
        <text
            data-number={kind}
            x={x}
            y={y}
            dy="0.345em"
            textAnchor="middle"
            fontSize={size}
            fontWeight={700}
            strokeWidth={Math.max(2.4, 0.16 * size)}
            strokeLinejoin="round"
            className="fill-on-board stroke-felt [paint-order:stroke]"
        >
            {count}
        </text>
    );
}

/** A white house with a dark door. */
function Station(place: SVGProps<SVGSVGElement>) {
    return (
        <svg viewBox="0 0 24 24" className="overflow-visible" {...place}>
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
    picture: { box },
}: {
    city: City;
    scale: number;
    picture: CityPicture;
}) {
    const { side, push } = city.label;
    const { left, top } = namePlace(city.label, box, {
        width: 0,
        height: NAME_LINE,
    });
    const isPushedAside = side === 'n' || side === 's';

    return (
        <text
            data-name={city.id}
            x={city.x * scale + left}
            y={city.y * scale + top + NAME_LINE / 2}
            dy="0.33em"
            textAnchor={
                isPushedAside ? 'middle' : side === 'w' ? 'end' : 'start'
            }
            style={
                isPushedAside
                    ? {
                          transformBox: 'fill-box',
                          transform: `translateX(${(0.5 - push) * 100}%)`,
                      }
                    : undefined
            }
        >
            {cityName(city)}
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
