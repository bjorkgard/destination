import { Minimize2, ZoomIn, ZoomOut } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useImperativeHandle, useLayoutEffect, useRef, useState } from 'react';
import type { MouseEvent, Ref } from 'react';
import {
    AreaLabels,
    ClaimLine,
    LastMoveMark,
    RouteBadge,
    RouteShape,
    Shade,
    StationMark,
    StationName,
    TripLine,
    TripPins,
} from '@/components/game/board-shapes';
import type { MarkedTrip } from '@/components/game/board-shapes';
import { focusRing } from '@/components/game/controls';
import {
    claimedRoutes,
    endsLabel,
    findRoute,
    fitScale,
    isClosedForAll,
    middleOf,
    newRouteIds,
    routeFacts,
    routesNear,
    routesToDraw,
    takenReason,
} from '@/lib/game';
import type { Point, Size } from '@/lib/game';
import { cn } from '@/lib/utils';
import type { GameData, GameMap, Route, Rules } from '@/types/game';
import { t } from '@/lib/i18n';
import {
    DETAIL_SCALE,
    PARALLEL_SHIFT,
    SCALE_STEP,
    centreOf,
    fittingScales,
    markerSizes,
    pointAt,
    scrollTo,
    shownSize,
} from '../../lib/board-view';
import { BoardGround } from './board-ground';
import { useFrame } from './use-frame';
import { usePieceDrop } from './use-piece-drop';

/** How far from a station or a route a tap still counts, in pixels. */
const TAP_DISTANCE = 22;

type Zoom = 'whole' | 'wide' | number;

type SeenPart = { scroll: Point; view: Size };

export type BoardHandle = {
    /** Bring the points to the centre, and zoom out only if they do not fit. */
    show: (points: Point[]) => void;
    zoomTo: (scale: number, centre: Point) => void;
};

type TapHandlers = {
    onTapStation: (stationId: string) => void;
    onTapRoutes: (routes: Route[]) => void;
    /** On the map, with no station and no route near. */
    onTapEmpty: () => void;
};

export function Board({
    ref,
    map,
    game,
    rules,
    isDesktop,
    claimable,
    selectedRouteId,
    selectedStationId,
    trips,
    className,
    ...tapHandlers
}: TapHandlers & {
    ref: Ref<BoardHandle>;
    map: GameMap;
    game: GameData;
    rules: Rules;
    isDesktop: boolean;
    claimable: Set<string>;
    selectedRouteId: string | null;
    selectedStationId: string | null;
    trips: MarkedTrip[];
    className?: string;
}) {
    const scroller = useRef<HTMLDivElement>(null);
    const shownScale = useRef(0);
    const shownFrame = useRef(0);
    /** What the player saw last. Once the frame has changed, the scroller only tells where the board has ended up. */
    const seen = useRef<SeenPart>({
        scroll: { x: 0, y: 0 },
        view: { width: 0, height: 0 },
    });
    const [size, setSize] = useState<Size>({ width: 0, height: 0 });
    const [outerSize, setOuterSize] = useState<Size>(size);
    const [view, setView] = useState<{ zoom: Zoom; centre: Point | null }>({
        zoom: isDesktop ? 'wide' : 'whole',
        centre: null,
    });

    const frame = useFrame();
    const shown = shownSize(frame);
    const { whole, wide, isWholeWide } = fittingScales(outerSize, size, frame);
    const scale =
        view.zoom === 'whole' ? whole : view.zoom === 'wide' ? wide : view.zoom;
    const isWhole = view.zoom === 'wide' ? isWholeWide : scale === whole;
    const steps = [whole, ...(isDesktop ? [wide] : []), 1, 1.5].sort(
        (a, b) => a - b,
    );
    const nextStep = steps.find((step) => step > scale + SCALE_STEP);
    const previousStep = steps.findLast((step) => step < scale - SCALE_STEP);

    const isOverview = scale < DETAIL_SCALE;

    useLayoutEffect(() => {
        const observer = new ResizeObserver(([entry]) => {
            seen.current = seenPart(entry.target);
            setSize({
                width: entry.contentRect.width,
                height: entry.contentRect.height,
            });
            setOuterSize({
                width: entry.borderBoxSize[0].inlineSize,
                height: entry.borderBoxSize[0].blockSize,
            });
        });

        observer.observe(scroller.current!);

        return () => observer.disconnect();
    }, []);

    useLayoutEffect(() => {
        const { current: element } = scroller;
        const isSameScale = shownScale.current === scale;
        const oldFrame = shownFrame.current;
        // Only the window has changed then, so the board stays where the player has it.
        const isReframed = isSameScale && oldFrame !== frame;
        shownScale.current = scale;
        shownFrame.current = frame;

        if (element === null || view.centre === null) {
            return;
        }

        const centre = isReframed
            ? centreOf(seen.current.scroll, seen.current.view, scale, oldFrame)
            : view.centre;

        element.scrollTo({
            ...scrollTo(centre, seenPart(element).view, scale, frame),
            behavior:
                isSameScale &&
                !isReframed &&
                !window.matchMedia('(prefers-reduced-motion: reduce)').matches
                    ? 'smooth'
                    : 'instant',
        });
    }, [view, scale, frame]);

    usePieceDrop(scroller, game, map, scale);

    useImperativeHandle(ref, () => ({
        show(points) {
            const fitting = fitScale(points, scale, whole, size);

            setView({
                zoom:
                    fitting === scale
                        ? view.zoom
                        : fitting === whole
                          ? 'whole'
                          : fitting,
                centre: middleOf(points),
            });
        },
        zoomTo(zoom, centre) {
            setView({ zoom, centre });
        },
    }));

    function zoomFromCentre(step: number | undefined) {
        const element = scroller.current;

        if (step === undefined || element === null) {
            return;
        }

        const { scroll, view: visible } = seenPart(element);

        setView({
            zoom: step === whole ? 'whole' : step,
            centre: centreOf(scroll, visible, scale, frame),
        });
    }

    function handleTap(event: MouseEvent<SVGSVGElement>) {
        const box = event.currentTarget.getBoundingClientRect();
        const point = pointAt(
            { x: event.clientX - box.left, y: event.clientY - box.top },
            scale,
            frame,
        );

        if (isOverview) {
            setView({ zoom: 1, centre: point });

            return;
        }

        reportTap(point, scale, map, tapHandlers);
    }

    return (
        <div
            className={cn(
                'relative min-h-0 flex-1 short:h-[240px] short:flex-none',
                className,
            )}
        >
            <div
                ref={scroller}
                role="region"
                aria-label={t('Map. Use the arrow keys to move.')}
                tabIndex={0}
                onScroll={(event) => {
                    seen.current = seenPart(event.currentTarget);
                }}
                className={cn(
                    'absolute inset-0 flex scheme-dark outline-none focus-visible:ring-[3px] focus-visible:ring-white focus-visible:ring-inset',
                    // A scrollbar changes the size that these two scales come from, so it must not come and go.
                    isWhole
                        ? 'overflow-hidden'
                        : scale === wide
                          ? 'overflow-x-hidden overflow-y-scroll'
                          : 'overflow-auto',
                )}
            >
                {scale > 0 && (
                    <div
                        className="relative m-auto shrink-0"
                        style={{
                            width: shown.width * scale,
                            height: shown.height * scale,
                        }}
                    >
                        <BoardGround map={map} scale={scale} frame={frame} />
                        <svg
                            role="img"
                            aria-label={t(
                                'Map of Göteborg. :claimed of :count routes claimed. Use the Routes tab to choose a route.',
                                {
                                    claimed: claimedRoutes(game).size,
                                    count: map.routes.length,
                                },
                            )}
                            viewBox={`${-frame} ${-frame} ${shown.width} ${shown.height}`}
                            onClick={handleTap}
                            className="relative size-full select-none"
                        >
                            <BoardDrawing
                                map={map}
                                game={game}
                                rules={rules}
                                scale={scale}
                                frame={frame}
                                claimable={claimable}
                                selectedRouteId={selectedRouteId}
                                selectedStationId={selectedStationId}
                                trips={trips}
                            />
                        </svg>
                    </div>
                )}
            </div>
            <div className="absolute start-2 top-2 flex gap-2">
                <ZoomButton
                    label={t('Zoom out')}
                    icon={ZoomOut}
                    isDisabled={previousStep === undefined}
                    onClick={() => zoomFromCentre(previousStep)}
                />
                <ZoomButton
                    label={t('Zoom in')}
                    icon={ZoomIn}
                    isDisabled={nextStep === undefined}
                    onClick={() => zoomFromCentre(nextStep)}
                />
                <ZoomButton
                    label={t('Show whole map')}
                    icon={Minimize2}
                    onClick={() => setView({ zoom: 'whole', centre: null })}
                />
            </div>
        </div>
    );
}

/** Tells what a tap in the detail view is on: the nearest station, otherwise the routes, otherwise nothing. */
export function reportTap(
    point: Point,
    scale: number,
    map: GameMap,
    { onTapStation, onTapRoutes, onTapEmpty }: TapHandlers,
): void {
    const distance = TAP_DISTANCE / scale;
    const [nearest] = map.stations
        .map((station) => ({
            station,
            distance: Math.hypot(station.x - point.x, station.y - point.y),
        }))
        .sort((a, b) => a.distance - b.distance);

    if (nearest.distance <= distance) {
        onTapStation(nearest.station.id);

        return;
    }

    const routes = routesNear(point, distance, map, PARALLEL_SHIFT);

    if (routes.length > 0) {
        onTapRoutes(routes);
    } else {
        onTapEmpty();
    }
}

/** All that lies on the ground of the board. The order decides what a picked route is lifted out of. */
export function BoardDrawing({
    map,
    game,
    rules,
    scale,
    frame,
    claimable,
    selectedRouteId,
    selectedStationId,
    trips,
}: {
    map: GameMap;
    game: GameData;
    rules: Rules;
    scale: number;
    frame: number;
    claimable: Set<string>;
    selectedRouteId: string | null;
    selectedStationId: string | null;
    trips: MarkedTrip[];
}) {
    const isOverview = scale < DETAIL_SCALE;
    const owners = claimedRoutes(game);
    const newRoutes = new Set(newRouteIds(game));
    const markers = markerSizes(map, owners, scale);
    const selected =
        selectedRouteId === null ? null : findRoute(map, selectedRouteId);
    const isShaded = selected !== null && claimable.has(selected.id);

    return (
        <>
            {map.routes
                .filter(
                    (route) => newRoutes.has(route.id) && route !== selected,
                )
                .map((route) => (
                    <LastMoveMark
                        key={route.id}
                        route={route}
                        map={map}
                        parallelShift={PARALLEL_SHIFT}
                        isOverview={isOverview}
                    />
                ))}
            {isOverview &&
                map.routes
                    .filter(({ id }) => claimable.has(id))
                    .map((route) => (
                        <ClaimLine
                            key={route.id}
                            route={route}
                            map={map}
                            parallelShift={PARALLEL_SHIFT}
                        />
                    ))}
            {routesToDraw(map)
                .filter((route) => route !== selected)
                .map(shapeOf)}
            {trips
                .filter(({ hasLine }) => hasLine)
                .map(({ trip }) => (
                    <TripLine key={trip.id} trip={trip} map={map} />
                ))}
            <Shade
                isShaded={isShaded}
                x={-frame}
                y={-frame}
                {...shownSize(frame)}
            />
            {selected !== null && shapeOf(selected)}
            {map.stations.map((station) => (
                <StationMark
                    key={station.id}
                    station={station}
                    isSelected={station.id === selectedStationId}
                    isShaded={
                        isShaded &&
                        ![selected.from, selected.to].includes(station.id)
                    }
                />
            ))}
            {!isOverview && (
                <>
                    <AreaLabels />
                    {map.stations.map((station) => (
                        <StationName key={station.id} station={station} />
                    ))}
                </>
            )}
            {/* The pointer finds the route under a sign. */}
            <g data-signs="" className="pointer-events-none">
                {map.routes.map((route) => (
                    <RouteBadge
                        key={route.id}
                        route={route}
                        map={map}
                        parallelShift={PARALLEL_SHIFT}
                        isOverview={isOverview}
                        owner={owners.get(route.id)}
                        markerSize={markers.get(route.id)}
                        isClosed={isClosedForAll(route, owners, game, rules)}
                        isShaded={isShaded && route !== selected}
                    />
                ))}
            </g>
            <TripPins
                trips={trips}
                map={map}
                scale={scale}
                isOverview={isOverview}
            />
        </>
    );

    function shapeOf(route: Route) {
        const taken = takenReason(route, game, rules);

        return (
            <RouteShape
                key={route.id}
                route={route}
                map={map}
                parallelShift={PARALLEL_SHIFT}
                hoverText={[
                    endsLabel(route, map),
                    routeFacts(route, rules),
                    ...(taken === null ? [] : [taken]),
                ].join('\n')}
                scale={scale}
                isOverview={isOverview}
                owner={owners.get(route.id)}
                isClosed={isClosedForAll(route, owners, game, rules)}
                isClaimable={claimable.has(route.id)}
                isSelected={route === selected}
            />
        );
    }
}

/** How far the board is scrolled, and the size of the window on it without the scrollbars. */
function seenPart(element: Element): SeenPart {
    return {
        scroll: { x: element.scrollLeft, y: element.scrollTop },
        view: { width: element.clientWidth, height: element.clientHeight },
    };
}

function ZoomButton({
    label,
    icon: Icon,
    isDisabled = false,
    onClick,
}: {
    label: string;
    icon: LucideIcon;
    isDisabled?: boolean;
    onClick: () => void;
}) {
    return (
        <button
            type="button"
            aria-label={label}
            aria-disabled={isDisabled || undefined}
            onClick={isDisabled ? undefined : onClick}
            className={cn(
                'flex size-11 items-center justify-center rounded-md bg-white transition-colors hover:bg-game-tint aria-disabled:cursor-not-allowed aria-disabled:opacity-50',
                focusRing,
                'focus-visible:ring-white focus-visible:ring-offset-game-navy',
            )}
        >
            <Icon className="size-5" aria-hidden />
        </button>
    );
}
