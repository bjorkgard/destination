import { Fragment, useMemo, useRef } from 'react';
import type { MouseEvent, ReactNode, SVGProps } from 'react';
import { SHADE_FADE, shadeTime } from '@/components/table/marks';
import { TableSurface } from '@/components/table/table-surface';
import { t } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { numbersOf } from '../lib/chain';
import type { Numbers, Traveller } from '../lib/chain';
import {
    DISC,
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
    RoleDiscPlace,
} from '../lib/city-picture';
import {
    BOARD,
    CLOSE_SCALE,
    linkBetween,
    linkPaths,
    namePlace,
    placeOnBoard,
    showsNames,
} from '../lib/map-view';
import type { BoardPart, Box, Point } from '../lib/map-view';
import { cityName } from '../lib/names';
import { BADGE_SIZE, badgePlaces, badgeWidth } from '../lib/outbreak-badges';
import { sizeOf } from '../lib/trips';
import type { Trip } from '../lib/trips';
import { FEVERS } from '../types';
import type {
    City,
    Fever,
    Link,
    Match,
    Region,
    Role,
    Table,
    WorldMap as CityMap,
} from '../types';
import type { News } from '../use-match';
import { FeverShape, feverColor } from './fever';
import { Pawn } from './pawn';
import { ObjectArt, SHADOWS, useSheetPicture } from './piece-art';
import { RoleSymbol } from './role-symbol';
import { Station } from './station';
import type { MapView } from './use-map-view';
import { useMapMoves } from './use-map-moves';
import type { Leaving, Paling, Playing } from './use-map-moves';
import { FlatVehicle } from './vehicle';
import { WorldGround } from './world-ground';
import type { WorldSheet } from '../lib/world';
import { BoardPlaces } from './board-places';

/** Why a city is marked on the map. */
type Mark = 'free' | 'card' | 'protected' | 'guide';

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
    /** What shows of the board. */
    part?: BoardPart;
    /** Where the pawn can go: for free, or with the card of the city. Or what the Quarantine Specialist protects. */
    marks: Map<string, Mark>;
    picked: PickedCity | null;
    /** The lamp is down on a choice. */
    isShaded: boolean;
    /** The address of the picture that the objects are cut out of. Null while flat symbols stand in for them. */
    picture: string | null;
    /** The pieces that dissolve. */
    leaving?: Leaving | null;
    /** The pieces that turn pale. */
    paling?: Paling[];
    /** What travels, for pawns that are not yet seen where they stand. */
    trips?: Trip[];
    /** The pieces of an outbreak that travel. */
    travellers?: Traveller[];
    /** The numbers of the cities that broke out, and where the one of each lies. */
    numbers?: Numbers;
    numberPlaces?: Map<string, Box>;
};

/** The board: the map in a window that scrolls. One stop for Tab, and the arrow keys move the picture. */
export function WorldMap({
    view: { scroller, part, scale, space, isScrollable, arePlacesInUse },
    news,
    replays,
    onPlay,
    onPress,
    onOpen,
    ...drawing
}: Pick<DrawingProps, 'table' | 'marks' | 'picked' | 'isShaded'> & {
    view: MapView;
    /** What led to this position. Null when nothing is to move. */
    news: News | null;
    /** How many times its outbreaks were asked for again. */
    replays: number;
    /** Something begins or ends on the map. This is the one answer to whether anything plays. */
    onPlay: (playing: Playing) => void;
    /** The cities that the press may mean. None is a press beside them all. */
    onPress: (cityIds: string[]) => void;
    /** A press on a deck, a track or a fever that lies on the board. */
    onOpen: (sheet: WorldSheet) => void;
}) {
    const { map, match: last } = drawing.table;
    const { cityId: pickedId, from } = drawing.picked ?? {};
    const picture = useSheetPicture(map.sheet);
    const board = useRef<SVGSVGElement>(null);
    const { match, change, ...moving } = useMapMoves(
        board,
        { scroller, scale, part },
        news,
        drawing.table,
        replays,
        onPlay,
    );
    // For all that the answer plays, from its last position and with all its numbers, so that none of them moves meanwhile.
    const numberPlaces = useMemo(() => {
        const numbers = numbersOf(news?.events ?? []);

        return numbers.size === 0 || scale === 0
            ? undefined
            : badgePlaces(
                  numbers,
                  map,
                  cityPictures({ match: last, map }, scale),
                  namedCities(map, scale, [pickedId, from]),
                  scale,
                  part,
              );
    }, [news, map, last, scale, part, pickedId, from]);

    function handleClick({
        target,
        currentTarget,
        clientX,
        clientY,
    }: MouseEvent) {
        // A place on the board has done what it does.
        if ((target as Element).closest('button') !== null) {
            return;
        }

        const { x, y } = currentTarget
            .querySelector('svg[data-map]')!
            .getBoundingClientRect();

        onPress(
            pressedCities(
                drawing.table,
                placeOnBoard({ x: clientX - x, y: clientY - y }, scale, part),
                scale,
                part,
            ),
        );
    }

    return (
        <TableSurface
            material="felt"
            // A picture with its own colours, whose contrast is checked.
            className="h-full rounded-none bg-(--color-sea) bg-none! forced-color-adjust-none four-fevers-side:rounded-piece four-fevers-tablet-low:rounded-piece four-fevers-tablet:rounded-piece four-fevers-wide:rounded-piece four-fevers-board:[box-shadow:var(--board-edge)]"
        >
            <div
                ref={scroller}
                role="region"
                aria-label={t('Map. Use the arrow keys to move.')}
                tabIndex={0}
                onClick={handleClick}
                className={cn(
                    // useMapView reads which part of the board shows, and how high the row of numbers is over the close map: 8 px and 44 to press.
                    'absolute inset-0 flex touch-manipulation scheme-dark outline-none focus-visible:ring-[3px] focus-visible:ring-white focus-visible:ring-inset four-fevers-board:scroll-pt-13 four-fevers-board:[--shows-board:1]',
                    isScrollable ? 'overflow-auto' : 'overflow-hidden',
                )}
            >
                {scale > 0 && (
                    <div
                        className="relative mx-auto shrink-0"
                        style={{
                            marginTop: space.above,
                            marginBottom: space.below,
                            width: part.width * scale,
                            height: part.height * scale,
                        }}
                    >
                        <WorldGround map={map} scale={scale} part={part} />
                        {part === BOARD && (
                            <BoardPlaces
                                table={drawing.table}
                                shown={match}
                                change={change}
                                scale={scale}
                                picture={picture}
                                isInUse={arePlacesInUse}
                                onOpen={onOpen}
                            />
                        )}
                        <svg
                            ref={board}
                            data-map=""
                            // The board begins to the left of what a small window shows.
                            viewBox={`${part.left * scale} 0 ${part.width * scale} ${part.height * scale}`}
                            role="img"
                            aria-label={t(
                                'Map of the world. The button Cities has every city in a list.',
                            )}
                            // Pieces move over the places, and a press goes through to them.
                            className="pointer-events-none relative size-full overflow-visible select-none"
                        >
                            <MapDrawing
                                {...drawing}
                                table={{ ...drawing.table, match }}
                                scale={scale}
                                part={part}
                                picture={picture}
                                numberPlaces={numberPlaces}
                                {...moving}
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
    part = BOARD,
    marks,
    picked,
    isShaded,
    picture,
    leaving = null,
    paling = [],
    trips = [],
    travellers = [],
    numbers = new Map(),
    numberPlaces = new Map(),
}: DrawingProps) {
    const { map, match } = table;
    const isFar = scale < CLOSE_SCALE;
    const width = isFar ? 1.2 : Math.max(1.6, 2.1 * scale);
    const pictures = cityPictures(table, scale);
    const clear = map.cities.filter(
        ({ id }) => id === picked?.cityId || id === picked?.from,
    );
    const others = map.cities.filter((city) => !clear.includes(city));
    const hasNames = showsNames(scale);
    const named = namedCities(map, scale, [picked?.cityId, picked?.from]);
    const objectsOf = {
        map,
        fevers: match.fevers,
        seats: match.seats,
        scale,
        pictures,
        picture,
        left: leaving && whatLeft(table, leaving, pictures, scale),
        old: paling.length > 0 ? oldLooks(table, paling, scale) : null,
        marks: picked === null ? marks : new Map([[picked.cityId, 'picked']]),
    };

    return (
        <>
            <DiscColours />
            <ObjectEdge />
            {/* A dark line under each route, which keeps it apart from the coasts. */}
            <g
                transform={`scale(${scale})`}
                strokeWidth={width + 2.6}
                className="fill-none stroke-(--color-print) opacity-50"
            >
                {(['land', 'sea'] as const).map((kind) => (
                    <path
                        key={kind}
                        d={map.links
                            .filter((link) => link.kind === kind)
                            .flatMap((link) => linkPaths(link, map))
                            .join('')}
                        vectorEffect="non-scaling-stroke"
                        strokeDasharray={dashes(kind, isFar)}
                    />
                ))}
            </g>
            <g
                transform={`scale(${scale})`}
                strokeWidth={width}
                className="fill-none stroke-board-line"
            >
                {map.links.map((link) => (
                    <path
                        key={`${link.from} ${link.to}`}
                        data-link={`${link.from} ${link.to}`}
                        d={linkPaths(link, map).join('')}
                        vectorEffect="non-scaling-stroke"
                        strokeDasharray={dashes(link.kind, isFar)}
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
            {trips.length > 0 && (
                <Travellers
                    trips={trips}
                    map={map}
                    seats={match.seats}
                    scale={scale}
                    pictures={pictures}
                    picture={picture}
                />
            )}
            {travellers.length > 0 && (
                <SpreadingPieces
                    travellers={travellers}
                    sheet={map.sheet}
                    picture={picture}
                />
            )}
            <g
                data-layer="names"
                fontSize={12}
                fontWeight={600}
                strokeWidth={4.4}
                strokeLinejoin="round"
                className="fill-on-board stroke-(--color-print) [paint-order:stroke]"
            >
                {named.map((city) => (
                    <CityName
                        key={city.id}
                        city={city}
                        scale={scale}
                        picture={pictures.get(city.id)!}
                    />
                ))}
                {hasNames && <EdgeNames map={map} scale={scale} part={part} />}
            </g>
            {numbers.size > 0 && (
                <OutbreakNumbers
                    numbers={numbers}
                    table={table}
                    places={numberPlaces}
                />
            )}
        </>
    );
}

/** The cities whose names show: all of them, or those of a pick where there is no room. */
const namedCities = (
    { cities }: CityMap,
    scale: number,
    picked: (string | null | undefined)[],
): City[] =>
    showsNames(scale) ? cities : cities.filter(({ id }) => picked.includes(id));

const dashes = (kind: Link['kind'], isFar: boolean) =>
    kind === 'sea' ? (isFar ? '3 2.6' : '7 4.5') : undefined;

/** Along the link between two cities, or straight for a flight. */
function wayPath(from: string, to: string, map: CityMap): string {
    return linkPaths(linkBetween(from, to, map), map).join('');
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

/** What lies over the new look of a cured fever. Only its movement shows it, so it can leave nothing behind. */
const UNSEEN = {
    'aria-hidden': true,
    className: 'pointer-events-none',
    opacity: 0,
};

/** The fevers that turn pale, and every city as it is but with the look that they had. */
function oldLooks({ match, map }: Table, paling: Paling[], scale: number) {
    const fevers = new Set<PlacedObject['kind']>(
        paling.map(({ fever }) => fever),
    );

    return {
        fevers,
        pictures: cityPictures(
            {
                match: {
                    ...match,
                    cured: match.cured.filter((fever) => !fevers.has(fever)),
                },
                map,
            },
            scale,
        ),
    };
}

/**
 * What stands in these cities, one layer over all of them after another, so that no shadow, ground or ring covers what
 * stands in another city.
 */
function CityLayers({
    cities,
    map,
    fevers,
    seats,
    scale,
    pictures,
    picture,
    left,
    old,
    marks,
}: {
    cities: City[];
    map: CityMap;
    fevers: Match['fevers'];
    seats: Match['seats'];
    scale: number;
    pictures: Map<string, CityPicture>;
    picture: string | null;
    left: ReturnType<typeof whatLeft> | null;
    old: ReturnType<typeof oldLooks> | null;
    marks: Map<string, string>;
}) {
    const fromTheBack = cities.toSorted((a, b) => a.y - b.y);
    const layer = (
        name: string,
        draw: (city: CityPicture, id: string, region: Region) => ReactNode[],
        opacity?: number,
        filter?: string,
    ) => (
        <g data-layer={name} opacity={opacity}>
            {fromTheBack.map(({ id, x, y, region }) => {
                const inside = draw(pictures.get(id)!, id, region);

                return (
                    inside.some(Boolean) && (
                        <g
                            key={id}
                            data-city={id}
                            transform={`translate(${x * scale} ${y * scale})`}
                            filter={filter}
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
    const thing = (object: PlacedObject) => (
        <Thing
            object={object}
            picture={picture}
            sheet={map.sheet}
            seats={seats}
        />
    );
    /** Fever pieces and their ground lie on the disc. What stands beside it throws no shadow on the symbol. */
    const disc = (name: string, isUnderPieces: boolean) =>
        layer(name, ({ objects }, _, region) => [
            objects.some(
                ({ kind }) => kind !== 'pawn' && kind !== 'station',
            ) === isUnderPieces && (
                <Disc key="disc" fever={fevers[region]} scale={scale} />
            ),
        ]);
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
            {disc('discs', true)}
            {layer(
                'ground-shadows',
                ({ grounds }, id) => [
                    ...fading(shadowsLeft?.get(id)?.grounds, shadow),
                    ...grounds.map(shadow),
                ],
                SHADOWS.ground,
            )}
            {layer('grounds', ({ grounds }, id) => [
                ...fading(left?.get(id)?.grounds, ground),
                ...grounds.map((object, index) => (
                    <g key={object.name} data-full={object.kind}>
                        {ground(object)}
                        {old?.fevers.has(object.kind) && (
                            <g data-paling-ground={object.kind} {...UNSEEN}>
                                {ground(old.pictures.get(id)!.grounds[index])}
                            </g>
                        )}
                    </g>
                )),
            ])}
            {layer('rings', (_, id) => [
                marks.has(id) && (
                    <Ring key="ring" mark={marks.get(id)!} scale={scale} />
                ),
            ])}
            {layer(
                'shadows',
                ({ objects }, id) => [
                    // The groups are there without the picture too, so that a shadow grows on when that comes.
                    ...objects.map((object, index) => (
                        <g
                            key={index}
                            transform={`translate(${object.x} ${object.y})`}
                        >
                            <g
                                data-shadow={
                                    object.kind === 'pawn'
                                        ? `pawn-${object.which}`
                                        : object.kind
                                }
                            >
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
                ],
                SHADOWS.object,
            )}
            {disc('clear-discs', false)}
            {layer(
                'objects',
                ({ objects }, id) => [
                    ...objects.map((object, index) => (
                        // Each thing that can drop has a group of its own.
                        <g key={index} {...markOf(object)}>
                            {thing(object)}
                            {old?.fevers.has(object.kind) && (
                                <g data-paling={object.kind} {...UNSEEN}>
                                    {thing(
                                        old.pictures.get(id)!.objects[index],
                                    )}
                                </g>
                            )}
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
                ],
                undefined,
                picture === null ? undefined : 'url(#object-edge)',
            )}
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

/** How wide the seat's shape is on a vehicle, in pixels: where that is 28 px long, and where it is 40. */
const BADGE = { far: 8, near: 11 };

/**
 * What the pawns travel in, over all cities, each around 0 0. A pawn that steps over land is as it stands at its goal. Only
 * the movement shows them, so they can leave nothing behind.
 */
function Travellers({
    trips,
    map: { sheet },
    seats,
    scale,
    pictures,
    picture,
}: {
    trips: Trip[];
    map: CityMap;
    seats: Match['seats'];
    scale: number;
    pictures: Map<string, CityPicture>;
    picture: string | null;
}) {
    const size = sizeOf(scale);
    const badge = scale < CLOSE_SCALE ? BADGE.far : BADGE.near;
    const pawnOf = (seat: number) =>
        pictures
            .get(seats[seat].cityId)!
            .objects.find(
                ({ kind, which }) => kind === 'pawn' && which === seat,
            )!;
    /** Each picture of a vehicle that its way needs, or the flat one turned as much. */
    const vehicle = ({ carrier, headings }: Trip, part: 'object' | 'shadow') =>
        carrier !== 'pawn' &&
        headings.map((heading) => (
            <g key={heading} data-heading={heading} opacity={0}>
                {picture !== null ? (
                    <ObjectArt
                        picture={picture}
                        sheet={sheet}
                        object={{
                            name: `${carrier}-${heading}`,
                            x: 0,
                            y: 0,
                            size,
                        }}
                        part={part}
                    />
                ) : (
                    part === 'object' && (
                        <FlatVehicle
                            vehicle={carrier}
                            heading={heading}
                            size={size}
                        />
                    )
                )}
            </g>
        ));

    return (
        <g data-layer="travellers" aria-hidden className="pointer-events-none">
            <g opacity={SHADOWS.object}>
                {trips.map((trip) => (
                    <g key={trip.id} data-trip-shadow={trip.id} opacity={0}>
                        {trip.carrier === 'pawn'
                            ? picture !== null && (
                                  <ObjectArt
                                      picture={picture}
                                      sheet={sheet}
                                      object={pawnOf(trip.seat)}
                                      part="shadow"
                                  />
                              )
                            : vehicle(trip, 'shadow')}
                    </g>
                ))}
            </g>
            {trips.map((trip) => (
                <g key={trip.id} data-trip={trip.id} opacity={0}>
                    <g
                        filter={
                            picture === null ? undefined : 'url(#object-edge)'
                        }
                    >
                        {trip.carrier === 'pawn' ? (
                            <Thing
                                object={pawnOf(trip.seat)}
                                picture={picture}
                                sheet={sheet}
                                seats={seats}
                            />
                        ) : (
                            vehicle(trip, 'object')
                        )}
                    </g>
                    {trip.carrier !== 'pawn' && (
                        <Pawn
                            seat={trip.seat}
                            x={-badge / 2}
                            y={-badge / 2}
                            width={badge}
                            height={badge}
                        />
                    )}
                </g>
            ))}
        </g>
    );
}

/** A piece for each link of a city that breaks out, each around 0 0. Only the movement shows them, so they can leave nothing behind. */
function SpreadingPieces({
    travellers,
    sheet,
    picture,
}: {
    travellers: Traveller[];
    sheet: CityMap['sheet'];
    picture: string | null;
}) {
    return (
        <g data-layer="travellers" aria-hidden className="pointer-events-none">
            {picture !== null && (
                <g opacity={SHADOWS.object}>
                    {travellers.map(({ cityId, piece }) => (
                        <g key={cityId} data-spread-shadow={cityId} opacity={0}>
                            <ObjectArt
                                picture={picture}
                                sheet={sheet}
                                object={piece}
                                part="shadow"
                            />
                        </g>
                    ))}
                </g>
            )}
            {travellers.map(({ cityId, piece }) => (
                <g key={cityId} data-spread={cityId} opacity={0}>
                    <g
                        filter={
                            picture === null ? undefined : 'url(#object-edge)'
                        }
                    >
                        {picture === null ? (
                            <FlatThing object={piece} />
                        ) : (
                            <ObjectArt
                                picture={picture}
                                sheet={sheet}
                                object={piece}
                            />
                        )}
                    </g>
                </g>
            ))}
        </g>
    );
}

/**
 * On each city that broke out, over everything else. A later number in the same city has a wider badge that covers the one
 * before, which stays in view until it lands.
 */
function OutbreakNumbers({
    numbers,
    table: { map, rules },
    places,
}: {
    numbers: Numbers;
    table: Table;
    /** Each as wide as all the numbers that its city gets. */
    places: Map<string, Box>;
}) {
    return (
        <g
            data-layer="numbers-of-outbreaks"
            aria-hidden
            fontSize={12}
            fontWeight={700}
            className="pointer-events-none"
        >
            {map.cities.flatMap(({ id }) =>
                (numbers.get(id) ?? []).map((number, index, all) => {
                    const width = badgeWidth(index + 1);
                    const isLoss = number === rules.outbreaks;
                    const { right, top } = places.get(id)!;

                    return (
                        <g
                            key={`${id} ${number}`}
                            transform={`translate(${right - width / 2} ${top + BADGE_SIZE / 2})`}
                        >
                            <g data-outbreak={`${id}-${number}`}>
                                <rect
                                    x={-width / 2}
                                    y={-BADGE_SIZE / 2}
                                    width={width}
                                    height={BADGE_SIZE}
                                    rx={BADGE_SIZE / 2}
                                    strokeWidth={1.5}
                                    className={cn(
                                        'stroke-(--color-print)',
                                        isLoss
                                            ? 'fill-(--color-loss)'
                                            : 'fill-(--color-marker-outbreaks)',
                                    )}
                                />
                                <text
                                    dy="0.345em"
                                    textAnchor="middle"
                                    className={
                                        isLoss
                                            ? 'fill-white'
                                            : 'fill-(--color-print)'
                                    }
                                >
                                    {all.slice(0, index + 1).join(', ')}
                                </text>
                            </g>
                        </g>
                    );
                }),
            )}
        </g>
    );
}

/** An object where it stands, with the disc of its role on a pawn. */
function Thing({
    object,
    picture,
    sheet,
    seats,
}: {
    object: PlacedObject;
    picture: string | null;
    sheet: CityMap['sheet'];
    seats: Match['seats'];
}) {
    return (
        <>
            {picture === null ? (
                <FlatThing object={object} />
            ) : (
                <ObjectArt picture={picture} sheet={sheet} object={object} />
            )}
            {object.roleDisc && (
                <RoleDisc
                    role={seats[object.which].role}
                    place={object.roleDisc}
                />
            )}
        </>
    );
}

/**
 * A dark pixel round what stands in a city, since the bright land and the discs are as light as some of the objects. The
 * contrast check in objects.py measures with the same edge.
 */
function ObjectEdge() {
    return (
        <defs>
            {/* A size of its own: an object is cut out of the whole sheet, which would count too. Room for one that drops. */}
            <filter
                id="object-edge"
                filterUnits="userSpaceOnUse"
                x={-160}
                y={-180}
                width={320}
                height={320}
                colorInterpolationFilters="sRGB"
            >
                <feMorphology
                    in="SourceAlpha"
                    operator="dilate"
                    radius={1}
                    result="wider"
                />
                <feFlood floodColor="var(--color-print)" />
                <feComposite in2="wider" operator="in" />
                <feMerge>
                    <feMergeNode />
                    <feMergeNode in="SourceGraphic" />
                </feMerge>
            </filter>
        </defs>
    );
}

/** Each fever as the light on its disc and as the glow round it. */
function DiscColours() {
    return (
        <defs>
            {FEVERS.map((fever) => {
                const colour = feverColor(fever);

                return (
                    <Fragment key={fever}>
                        <radialGradient
                            id={`disc-${fever}`}
                            cx={0.35}
                            cy={0.3}
                            r={0.9}
                        >
                            <stop
                                stopColor={`color-mix(in srgb, ${colour}, white 34%)`}
                            />
                            <stop offset={0.55} stopColor={colour} />
                            <stop
                                offset={1}
                                stopColor={`color-mix(in srgb, ${colour}, black 16%)`}
                            />
                        </radialGradient>
                        <radialGradient id={`glow-${fever}`}>
                            <stop
                                offset={0.5}
                                stopColor={colour}
                                stopOpacity={0.75}
                            />
                            <stop
                                offset={1}
                                stopColor={colour}
                                stopOpacity={0}
                            />
                        </radialGradient>
                    </Fragment>
                );
            })}
        </defs>
    );
}

/**
 * The city itself, printed on the board: the colour and the symbol of the fever of its region in this match. The light line
 * keeps the dark edge apart from the sea.
 */
function Disc({ fever, scale }: { fever: Fever; scale: number }) {
    const radius = Math.max(DISC * scale, 6);
    const edge = scale < CLOSE_SCALE ? 1.2 : 1.5 * Math.max(1, 1.1 * scale);
    const size = 1.24 * radius;

    return (
        <>
            <circle
                r={1.95 * radius}
                fill={`url(#glow-${fever})`}
                className="contrast-more:hidden forced-colors:hidden"
            />
            <circle
                r={radius + 1.7 * edge}
                className="fill-board-line contrast-more:fill-[CanvasText] forced-colors:fill-[CanvasText]"
            />
            <circle
                r={radius + 0.8 * edge}
                className="fill-(--color-print) contrast-more:fill-[Canvas] forced-colors:fill-[Canvas]"
            />
            <circle
                r={radius - 0.35 * edge}
                fill={`url(#disc-${fever})`}
                className="contrast-more:fill-[Canvas] forced-colors:fill-[Canvas]"
            />
            <FeverShape
                fever={fever}
                x={-size / 2}
                y={-size / 2}
                width={size}
                height={size}
                className="size-auto text-(--color-print) contrast-more:text-[CanvasText] forced-colors:text-[CanvasText]"
            />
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
                className="stroke-(--color-print)"
            />
            <ellipse
                {...ellipse}
                strokeWidth={width}
                className="stroke-white"
                {...LINES[mark]}
            />
            {/* The dashed line of the guide goes round what to press, here as everywhere. */}
            {mark === 'guide' &&
                ['stroke-(--color-print)', 'stroke-white'].map(
                    (colour, index) => (
                        <ellipse
                            key={colour}
                            {...ellipse}
                            rx={ellipse.rx + 6}
                            ry={ellipse.ry + 6}
                            strokeWidth={index === 0 ? 5 : 3}
                            strokeDasharray={index === 0 ? undefined : '7 5'}
                            className={colour}
                        />
                    ),
                )}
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
                    className="size-auto overflow-visible stroke-(--color-print) [paint-order:stroke]"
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
            className="fill-(--color-print)"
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
            className="fill-on-board stroke-(--color-print) [paint-order:stroke]"
        >
            {count}
        </text>
    );
}

/** Light, with the symbol in dark print. Both keep their colours with more contrast too, as the pawn does. */
function RoleDisc({
    role,
    place: { x, y, size },
}: {
    role: Role;
    place: RoleDiscPlace;
}) {
    const symbol = 0.7 * size;

    return (
        <g>
            <circle
                cx={x}
                cy={y}
                r={(size - 1) / 2}
                className="fill-white stroke-(--color-print)"
            />
            <RoleSymbol
                role={role}
                x={x - symbol / 2}
                y={y - symbol / 2}
                width={symbol}
                height={symbol}
                className="size-auto text-(--color-print)"
            />
        </g>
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
function EdgeNames({
    map,
    scale,
    part,
}: {
    map: CityMap;
    scale: number;
    part: BoardPart;
}) {
    return edgeNamePlaces(map, scale, part).map((place) => {
        const { cityId, side, x, middle } = place;
        const name = cityName(map.cities.find(({ id }) => id === cityId)!);
        const isLeft = side === 'left';

        return (
            <text
                key={`${side} ${middle}`}
                data-edge={cityId}
                x={x}
                y={middle}
                dy="0.33em"
                textAnchor={isLeft ? 'start' : 'end'}
            >
                {isLeft ? `‹ ${name}` : `${name} ›`}
            </text>
        );
    });
}
