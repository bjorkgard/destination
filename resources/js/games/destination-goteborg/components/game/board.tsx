import { List, Minimize2, ZoomIn, ZoomOut } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import {
    useEffectEvent,
    useImperativeHandle,
    useLayoutEffect,
    useRef,
    useState,
} from 'react';
import type { MouseEvent, ReactNode, Ref } from 'react';
import {
    AreaLabels,
    ClaimLine,
    DarkLine,
    LastMoveMark,
    OwnerMarker,
    RouteShape,
    Shade,
    StationMark,
    StationName,
    TripLine,
    TripPins,
} from '@/components/game/board-shapes';
import { TableSurface } from '@/components/table/table-surface';
import { TactileButton } from '@/components/table/tactile-button';
import {
    claimedRoutes,
    endsLabel,
    findRoute,
    findStation,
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
import { isMotionReduced } from '@/lib/motion';
import { cn } from '@/lib/utils';
import type { GameData, GameMap, MarkedTrip, Route, Rules } from '@/types/game';
import { t } from '@/lib/i18n';
import {
    DETAIL_SCALE,
    NO_EDGE,
    PARALLEL_SHIFT,
    SCALE_STEP,
    SCROLLBAR,
    besideScrollbar,
    buttonInset,
    centreOf,
    firstView,
    fittingScales,
    isInPicture,
    isSignClear,
    markerSizes,
    pointAt,
    routeScale,
    scaleOf,
    scrollTo,
    seenPart,
    shownSize,
    zoomSteps,
} from '../../lib/board-view';
import type { Edge, Zoom } from '../../lib/board-view';
import {
    hasRoutesOnBoard,
    isSmallLayout,
    isWideLayout,
} from '../../lib/table-layout';
import type { TableLayout } from '../../lib/table-layout';
import type { Slip, TableMoment } from '../../lib/table-moment';
import { BoardGround } from './board-ground';
import { EdgeMarker } from './edge-marker';
import { ROUTES_BUTTON_ID } from './routes-sheet';
import { ScoreEdge } from './score-edge';
import { Shade as ObjectShade } from './shade';
import { usePieceDrop } from './use-piece-drop';
import type { FallingPiece } from './use-piece-drop';
import { useBoardEdge } from './use-table-layout';

/** How far from a station or a route a tap still counts, in pixels. */
const TAP_DISTANCE = 22;

/** So much of the board stays free over a slip, also when that is too high for it, in pixels. */
const LEAST_FREE = 100;

/** The height that the board buttons need. */
const BUTTON_ROOM = 64;

const MAP_CENTRE: Point = { x: 600, y: 400 };

/** The first view follows the window until the player changes it. */
type View = { zoom: 'first' | Zoom; centre: Point | null };

type SeenPart = ReturnType<typeof seenPart>;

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
    layout,
    cards,
    claimable,
    selectedRouteId,
    selectedStationId,
    trips,
    isShaded,
    slip,
    isGuide = false,
    message,
    coveredHeight = 0,
    className,
    onOpenRoutes,
    onDrop,
    onWholeChange,
    ...tapHandlers
}: TapHandlers &
    Pick<TableMoment, 'slip' | 'message'> & {
        ref: Ref<BoardHandle>;
        map: GameMap;
        game: GameData;
        rules: Rules;
        layout: TableLayout;
        /** What lies in the printed places, where the board has them, from the corner of the map. */
        cards?: (scale: number) => ReactNode;
        claimable: Set<string>;
        selectedRouteId: string | null;
        selectedStationId: string | null;
        trips: MarkedTrip[];
        /** The lamp is down on a choice. */
        isShaded: boolean;
        /** The guide's card lies on the table. */
        isGuide?: boolean;
        /** How much of the board the slip lies over, from the bottom edge, in pixels. */
        coveredHeight?: number;
        className?: string;
        onOpenRoutes: () => void;
        /** New pieces are on the board, and are to fall. */
        onDrop: (pieces: FallingPiece[]) => void;
        /** Whether all of the board shows now. */
        onWholeChange: (isWhole: boolean) => void;
    }) {
    const scroller = useRef<HTMLDivElement>(null);
    const shownScale = useRef(0);
    const shownEdge = useRef(NO_EDGE);
    /** What the player saw last. Once the edge has changed, the scroller only tells where the board has ended up. */
    const seen = useRef<SeenPart>({
        scroll: { x: 0, y: 0 },
        view: { width: 0, height: 0 },
    });
    /** Where the player was in the detail view before the overview. */
    const lastDetail = useRef<View>({ zoom: 1, centre: MAP_CENTRE });
    /** The picked route that the board has moved to. */
    const movedTo = useRef<string | null>(null);
    const [size, setSize] = useState<Size>({ width: 0, height: 0 });
    const [outerSize, setOuterSize] = useState<Size>(size);
    const [view, setView] = useState<View>({ zoom: 'first', centre: null });
    /** Where "Back to my place" leads. */
    const [ownPlace, setOwnPlace] = useState<View | null>(null);

    // A choice or a message ends the visit to another player's move.
    if (ownPlace !== null && (slip !== null || message !== null)) {
        setOwnPlace(null);
    }

    const edge = useBoardEdge();
    const shown = shownSize(edge);
    const covered = Math.min(
        coveredHeight,
        Math.max(0, outerSize.height - LEAST_FREE),
    );
    const isNearlyCovered =
        coveredHeight > 0 && outerSize.height - coveredHeight < BUTTON_ROOM;
    /** The part that nothing lies over. Everything is shown there. */
    const free = (part: Size): Size => ({
        ...part,
        height: part.height - covered,
    });
    const scales = fittingScales(
        free(outerSize),
        free(besideScrollbar(size, outerSize.width, layout)),
        edge,
    );
    const { whole, wide, isWholeWide } = scales;
    const zoom =
        view.zoom === 'first' ? firstView(outerSize, edge, layout) : view.zoom;
    const scale = scaleOf(zoom, scales, outerSize.width, edge);
    const isWhole = zoom === 'wide' ? isWholeWide : scale === whole;
    /** Also at a smaller scale than the one that fills the window. */
    const isAllShown = scale <= whole;
    const isWideAndLower = !isWhole && scale === wide;
    /** What stays free on the right of the full width because no scrollbar takes it, in pixels. */
    const gutter =
        layout === 'column' && isWideAndLower
            ? Math.max(0, SCROLLBAR - (outerSize.width - size.width))
            : 0;
    const room = free({ ...size, width: size.width - gutter });
    const steps = zoomSteps(scales);
    const nextStep = steps.find((step) => step.scale > scale + SCALE_STEP);
    const previousStep = steps.findLast(
        (step) => step.scale < scale - SCALE_STEP,
    );

    const isOverview = scale < DETAIL_SCALE;
    const inset = buttonInset(room, scale, edge);
    const buttons = isNearlyCovered
        ? 'none'
        : shownButtons(layout, slip, isWhole);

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

    // Before the browser draws, so that the page never shows the cards of the other view.
    useLayoutEffect(() => {
        onWholeChange(isAllShown);
    }, [isAllShown, onWholeChange]);

    const goToView = useEffectEvent(() => {
        const { current: element } = scroller;
        const isSameScale = shownScale.current === scale;
        const oldEdge = shownEdge.current;
        // Only the window has changed then, so the board stays where the player has it.
        const isReframed = isSameScale && oldEdge !== edge;
        shownScale.current = scale;
        shownEdge.current = edge;

        if (element === null || view.centre === null) {
            return;
        }

        const centre = isReframed
            ? centreOf(
                  seen.current.scroll,
                  free(seen.current.view),
                  scale,
                  oldEdge,
              )
            : view.centre;

        element.scrollTo({
            ...scrollTo(
                centre,
                free(seenPart(element, gutter).view),
                scale,
                edge,
            ),
            behavior:
                isSameScale && !isReframed && !isMotionReduced()
                    ? 'smooth'
                    : 'instant',
        });
    });

    useLayoutEffect(() => {
        goToView();
    }, [view, scale, edge]);

    const showPicked = useEffectEvent(() => {
        const { current: element } = scroller;

        if (selectedRouteId === null || element === null || scale === 0) {
            movedTo.current = null;

            return;
        }

        const { scroll, view: visible } = seenPart(element, gutter);
        const isFree =
            !isOverview &&
            isInPicture(endsOf(selectedRouteId), {
                scroll,
                view: free(visible),
                scale,
                edge,
            });

        // While the board is on its way, what shows now is not what will show.
        if (isFree && movedTo.current !== selectedRouteId) {
            return;
        }

        movedTo.current = selectedRouteId;
        showRoute(selectedRouteId);
    });

    // The slip is measured after it has opened, so the board may have to move a second time.
    useLayoutEffect(() => {
        showPicked();
    }, [selectedRouteId, covered]);

    usePieceDrop(scroller, game, map, scale, onDrop);

    useImperativeHandle(ref, () => ({
        show(points) {
            const fitting = fitScale(points, scale, whole, room);

            changeView({
                zoom:
                    fitting === scale
                        ? view.zoom
                        : fitting === whole
                          ? 'whole'
                          : fitting,
                centre: middleOf(points),
            });
        },
        zoomTo(nextZoom, centre) {
            changeView({ zoom: nextZoom, centre });
        },
    }));

    function endsOf(routeId: string): Point[] {
        const { from, to } = findRoute(map, routeId);

        return [findStation(map, from), findStation(map, to)];
    }

    /** What the player sees now, to come back to. */
    function currentView(): View {
        const { scroll, view: visible } = seenPart(scroller.current!, gutter);

        return {
            zoom: view.zoom,
            centre: centreOf(scroll, free(visible), scale, edge),
        };
    }

    function changeView(next: View) {
        if (!isOverview && !isWhole) {
            lastDetail.current = { ...currentView(), zoom: scale };
        }

        setView(next);
    }

    /** Brings a route and its two stations into the free part, in the detail view. */
    function showRoute(routeId: string) {
        const ends = endsOf(routeId);
        const fitting = routeScale(ends, scale, room);

        changeView({
            zoom: fitting === scale ? view.zoom : fitting,
            centre: middleOf(ends),
        });
    }

    function zoomFromCentre({ zoom: step }: { zoom: Zoom }) {
        changeView({ ...currentView(), zoom: step });
    }

    function handleTap(event: MouseEvent<SVGSVGElement>) {
        const box = event.currentTarget.getBoundingClientRect();
        const point = pointAt(
            { x: event.clientX - box.left, y: event.clientY - box.top },
            scale,
            edge,
        );

        if (isOverview) {
            changeView({ zoom: 1, centre: point });

            return;
        }

        reportTap(point, scale, map, tapHandlers);
    }

    return (
        <TableSurface
            material="felt"
            className={cn(
                // The table that it lies on shows round the map, with its own lamp.
                'goteborg-board h-full rounded-none bg-transparent bg-none! [--focus-gap:var(--color-land)] [--guide-pointer:white]',
                className,
            )}
        >
            <div
                ref={scroller}
                role="region"
                aria-label={t('Map. Use the arrow keys to move.')}
                tabIndex={0}
                onScroll={(event) => {
                    seen.current = seenPart(event.currentTarget, gutter);
                }}
                className={cn(
                    'absolute inset-0 flex scheme-light outline-none focus-visible:focus-table-inset',
                    // A scrollbar changes the size that these two scales come from, so it must not come and go.
                    isWhole
                        ? 'overflow-hidden'
                        : isWideAndLower
                          ? 'overflow-x-hidden overflow-y-scroll'
                          : 'overflow-auto',
                )}
            >
                {scale > 0 && (
                    // Under the board is room to scroll it up from under the slip.
                    <div
                        className="m-auto shrink-0"
                        style={{
                            paddingBottom: covered,
                            paddingInlineEnd: gutter,
                        }}
                    >
                        <div
                            className="relative"
                            style={{
                                width: shown.width * scale,
                                height: shown.height * scale,
                            }}
                        >
                            <BoardGround
                                map={map}
                                rules={rules}
                                scale={scale}
                                edge={edge}
                                hasSign={isSignClear(
                                    room,
                                    scale,
                                    edge,
                                    buttonCount(layout),
                                    inset,
                                )}
                            />
                            <svg
                                role="img"
                                aria-label={t(
                                    'Map of Göteborg. :claimed of :count routes claimed. Use the Routes button to choose a route.',
                                    {
                                        claimed: claimedRoutes(game).size,
                                        count: map.routes.length,
                                    },
                                )}
                                viewBox={`${-edge.frame} ${-edge.frame} ${shown.width} ${shown.height}`}
                                onClick={handleTap}
                                // The marks are checked on the colours of the ground, which keeps its own too.
                                className="relative size-full forced-color-adjust-none select-none"
                            >
                                <BoardDrawing
                                    map={map}
                                    game={game}
                                    rules={rules}
                                    scale={scale}
                                    edge={edge}
                                    claimable={claimable}
                                    selectedRouteId={selectedRouteId}
                                    selectedStationId={selectedStationId}
                                    trips={trips}
                                    isShaded={isShaded}
                                />
                            </svg>
                            {cards && (
                                // Beside the drawing, so that a press on a card is no tap on the map.
                                <div
                                    className="absolute isolate"
                                    style={{
                                        left: edge.frame * scale,
                                        top: edge.frame * scale,
                                    }}
                                >
                                    {cards(scale)}
                                </div>
                            )}
                        </div>
                    </div>
                )}
            </div>
            {buttons !== 'none' && (
                <BoardButtons
                    layout={layout}
                    hasGuideOrOffer={isGuide || slip === 'keep_trips'}
                    isOverview={isOverview || isWhole}
                    isOnlyWholeMap={buttons === 'whole-map'}
                    isShaded={isShaded}
                    inset={inset}
                    onZoomOut={
                        previousStep === undefined
                            ? undefined
                            : () => zoomFromCentre(previousStep)
                    }
                    onZoomIn={
                        nextStep === undefined
                            ? undefined
                            : () => zoomFromCentre(nextStep)
                    }
                    onShowWhole={() => {
                        changeView({ zoom: 'whole', centre: null });

                        if (buttons === 'whole-map') {
                            // The button goes now.
                            scroller.current!.focus({ preventScroll: true });
                        }
                    }}
                    onReturn={() => changeView(lastDetail.current)}
                    onOpenRoutes={onOpenRoutes}
                />
            )}
            <EdgeMarker
                scroller={scroller}
                scale={scale}
                edge={edge}
                gutter={gutter}
                size={outerSize}
                game={game}
                map={map}
                slip={slip}
                message={message}
                buttonCount={buttonCount(layout)}
                buttonInset={inset}
                isAway={ownPlace !== null}
                onShow={(routeId) => {
                    setOwnPlace(ownPlace ?? currentView());
                    showRoute(routeId);
                }}
                onBack={() => {
                    changeView(ownPlace!);
                    setOwnPlace(null);
                    // The button is gone now.
                    scroller.current!.focus({ preventScroll: true });
                }}
            />
        </TableSurface>
    );
}

/**
 * Where the slip leaves little of the board, the buttons would cover the route or a pin. While trips are chosen, the way
 * back to the whole map stays.
 */
export function shownButtons(
    layout: TableLayout,
    slip: Slip | null,
    isWhole: boolean,
): 'all' | 'whole-map' | 'none' {
    if (slip === 'keep_trips' && isSmallLayout(layout)) {
        return isWhole ? 'none' : 'whole-map';
    }

    return slip === 'route' && (layout === 'phone' || layout === 'tablet-low')
        ? 'none'
        : 'all';
}

/** With "Routes" where it can be, so that nothing beside the buttons moves when it comes. */
function buttonCount(layout: TableLayout): number {
    return (
        (isWideLayout(layout) ? 3 : 1) +
        (hasRoutesOnBoard(layout, true) ? 1 : 0)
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
    edge,
    claimable,
    selectedRouteId,
    selectedStationId,
    trips,
    isShaded = false,
}: {
    map: GameMap;
    game: GameData;
    rules: Rules;
    scale: number;
    edge: Edge;
    claimable: Set<string>;
    selectedRouteId: string | null;
    selectedStationId: string | null;
    trips: MarkedTrip[];
    /** The lamp is down on a choice, on the board or beside it. */
    isShaded?: boolean;
}) {
    const isOverview = scale < DETAIL_SCALE;
    const owners = claimedRoutes(game);
    const newRoutes = new Set(newRouteIds(game));
    const markers = markerSizes(map, owners, scale);
    const selected =
        selectedRouteId === null ? null : findRoute(map, selectedRouteId);
    /** The routes with white lines round them, by what those say. */
    const lastMove = map.routes.filter(
        (route) => newRoutes.has(route.id) && route !== selected,
    );
    const toClaim = isOverview
        ? map.routes.filter(({ id }) => claimable.has(id))
        : [];

    return (
        <>
            {map.routes
                .filter(
                    (route) =>
                        route === selected ||
                        lastMove.includes(route) ||
                        toClaim.includes(route),
                )
                .map((route) => (
                    <DarkLine
                        key={route.id}
                        route={route}
                        map={map}
                        parallelShift={PARALLEL_SHIFT}
                        isOverview={isOverview}
                        isClaimed={owners.has(route.id)}
                        isOwn={owners.get(route.id) === game.view.seat}
                        isClaimLine={
                            route !== selected && !lastMove.includes(route)
                        }
                    />
                ))}
            {lastMove.map((route) => (
                <LastMoveMark
                    key={route.id}
                    route={route}
                    map={map}
                    parallelShift={PARALLEL_SHIFT}
                    isOverview={isOverview}
                />
            ))}
            {toClaim.map((route) => (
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
            {edge.frame > 0 && !isOverview && (
                <ScoreEdge game={game} scale={scale} edge={edge} />
            )}
            <Shade
                isShaded={isShaded}
                x={-edge.frame}
                y={-edge.frame}
                {...shownSize(edge)}
            />
            {selected !== null && shapeOf(selected)}
            {map.stations.map((station) => (
                <StationMark
                    key={station.id}
                    station={station}
                    isSelected={station.id === selectedStationId}
                    isShaded={
                        isShaded &&
                        station.id !== selected?.from &&
                        station.id !== selected?.to
                    }
                />
            ))}
            {!isOverview && (
                <>
                    <AreaLabels />
                    {map.stations.map((station) => (
                        <StationName
                            key={station.id}
                            station={station}
                            className="fill-on-board stroke-(--color-name-edge)"
                        />
                    ))}
                </>
            )}
            {/* The pointer finds the route under a marker. */}
            <g data-signs="" className="pointer-events-none">
                {map.routes.map((route) => (
                    <OwnerMarker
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
                parallelShift={PARALLEL_SHIFT}
                markers={markers}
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
                isOwn={owners.get(route.id) === game.view.seat}
                isClosed={isClosedForAll(route, owners, game, rules)}
                isClaimable={claimable.has(route.id)}
                isSelected={route === selected}
            />
        );
    }
}

/** The buttons in the corner of the board. One that is given nothing to do is disabled. */
export function BoardButtons({
    layout,
    hasGuideOrOffer = false,
    isOverview,
    isOnlyWholeMap,
    isShaded,
    inset = { x: 0, y: 0 },
    onZoomOut,
    onZoomIn,
    onShowWhole,
    onReturn,
    onOpenRoutes,
}: {
    layout: TableLayout;
    /** They lie where "Routes" has its place beside the board. */
    hasGuideOrOffer?: boolean;
    isOverview: boolean;
    /** The other buttons are away. */
    isOnlyWholeMap: boolean;
    isShaded: boolean;
    /** From the corner of the board to that of the map, in pixels. */
    inset?: Point;
    onZoomOut?: () => void;
    onZoomIn?: () => void;
    onShowWhole: () => void;
    /** From the overview to the last place in the detail view. */
    onReturn: () => void;
    onOpenRoutes: () => void;
}) {
    const isWide = isWideLayout(layout);
    const isReturn = isOverview && !isWide && !isOnlyWholeMap;

    return (
        <div
            className="absolute start-2 top-2 flex gap-2"
            style={{ marginInlineStart: inset.x, marginTop: inset.y }}
        >
            {isWide && (
                <>
                    <BoardButton
                        label={t('Zoom out')}
                        icon={ZoomOut}
                        isShaded={isShaded}
                        onClick={onZoomOut}
                    />
                    <BoardButton
                        label={t('Zoom in')}
                        icon={ZoomIn}
                        isShaded={isShaded}
                        onClick={onZoomIn}
                    />
                </>
            )}
            <BoardButton
                label={isReturn ? t('Zoom in') : t('Show whole map')}
                icon={isReturn ? ZoomIn : Minimize2}
                isShaded={isShaded}
                onClick={isReturn ? onReturn : onShowWhole}
            />
            {hasRoutesOnBoard(layout, hasGuideOrOffer) && !isOnlyWholeMap && (
                <BoardButton
                    id={ROUTES_BUTTON_ID}
                    label={t('Routes')}
                    icon={List}
                    isShaded={isShaded}
                    onClick={onOpenRoutes}
                />
            )}
        </div>
    );
}

function BoardButton({
    id,
    label,
    icon: Icon,
    isShaded,
    onClick,
}: {
    id?: string;
    label: string;
    icon: LucideIcon;
    isShaded: boolean;
    onClick: (() => void) | undefined;
}) {
    return (
        // The guide points with white dashes, which need a dark band on the pale map.
        <div className="relative rounded-enamel has-data-guide-pointer:shadow-[0_0_0_8px_var(--color-strip)]">
            <TactileButton
                id={id}
                variant="white"
                aria-label={label}
                isDisabled={onClick === undefined}
                onClick={onClick}
                className="size-11 min-h-0 p-0"
            >
                <Icon className="size-5" aria-hidden />
            </TactileButton>
            <ObjectShade isShaded={isShaded} className="rounded-enamel" />
        </div>
    );
}
