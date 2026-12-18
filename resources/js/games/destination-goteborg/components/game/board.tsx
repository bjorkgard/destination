import { Minimize2, ZoomIn, ZoomOut } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useImperativeHandle, useLayoutEffect, useRef, useState } from 'react';
import type { MouseEvent, Ref } from 'react';
import {
    AreaLabels,
    Land,
    RouteBadge,
    RouteMarks,
    RouteShape,
    StationMark,
    StationName,
    TripLine,
    TripPins,
} from '@/components/game/board-shapes';
import type { MarkedTrip } from '@/components/game/board-shapes';
import { focusRing } from '@/components/game/controls';
import {
    claimedRoutes,
    fitScale,
    isClosedForAll,
    middleOf,
    newRouteIds,
    routesNear,
} from '@/lib/game';
import type { Point, Size } from '@/lib/game';
import { cn } from '@/lib/utils';
import type { GameData, GameMap, Route, Rules } from '@/types/game';
import { t } from '@/lib/i18n';

const WIDTH = 1200;
const HEIGHT = 800;

/** How far from a station or a route a tap still counts, in pixels. */
const TAP_DISTANCE = 22;

/** Under this scale the board is an overview, without names and types. */
const DETAIL_SCALE = 0.75;

/** Two zoom steps that are closer than this count as one. */
const SCALE_STEP = 0.05;

type Zoom = 'whole' | 'wide' | number;

export type BoardHandle = {
    /** Bring the points to the centre, and zoom out only if they do not fit. */
    show: (points: Point[]) => void;
    zoomTo: (scale: number, centre: Point) => void;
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
    onTapStation,
    onTapRoutes,
    className,
}: {
    ref: Ref<BoardHandle>;
    map: GameMap;
    game: GameData;
    rules: Rules;
    isDesktop: boolean;
    claimable: Set<string>;
    selectedRouteId: string | null;
    selectedStationId: string | null;
    trips: MarkedTrip[];
    onTapStation: (stationId: string) => void;
    onTapRoutes: (routes: Route[]) => void;
    className?: string;
}) {
    const scroller = useRef<HTMLDivElement>(null);
    const shownScale = useRef(0);
    const [size, setSize] = useState<Size>({ width: 0, height: 0 });
    const [view, setView] = useState<{ zoom: Zoom; centre: Point | null }>({
        zoom: isDesktop ? 'wide' : 'whole',
        centre: null,
    });

    const whole = Math.min(size.width / WIDTH, size.height / HEIGHT);
    const fullWidth = size.width / WIDTH;
    const isWholeWide = whole >= DETAIL_SCALE && whole > fullWidth - SCALE_STEP;
    const wide = isWholeWide ? whole : fullWidth;
    const scale =
        view.zoom === 'whole' ? whole : view.zoom === 'wide' ? wide : view.zoom;
    const steps = [whole, ...(isDesktop ? [wide] : []), 1, 1.5].sort(
        (a, b) => a - b,
    );
    const nextStep = steps.find((step) => step > scale + SCALE_STEP);
    const previousStep = steps.findLast((step) => step < scale - SCALE_STEP);

    const isOverview = scale < DETAIL_SCALE;
    const parallelShift = isOverview ? 10 : 7;
    const owners = claimedRoutes(game);
    const newRoutes = new Set(newRouteIds(game));

    useLayoutEffect(() => {
        const observer = new ResizeObserver(([entry]) =>
            setSize({
                width: entry.contentRect.width,
                height: entry.contentRect.height,
            }),
        );

        observer.observe(scroller.current!);

        return () => observer.disconnect();
    }, []);

    useLayoutEffect(() => {
        const { current: element } = scroller;
        const isSameScale = shownScale.current === scale;
        shownScale.current = scale;

        if (element === null || view.centre === null) {
            return;
        }

        element.scrollTo({
            left: view.centre.x * scale - element.clientWidth / 2,
            top: view.centre.y * scale - element.clientHeight / 2,
            behavior:
                isSameScale &&
                !window.matchMedia('(prefers-reduced-motion: reduce)').matches
                    ? 'smooth'
                    : 'instant',
        });
    }, [view, scale]);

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

        const middle = (scroll: number, client: number, total: number) =>
            total * scale <= client ? total / 2 : (scroll + client / 2) / scale;

        setView({
            zoom: step === whole ? 'whole' : step,
            centre: {
                x: middle(element.scrollLeft, element.clientWidth, WIDTH),
                y: middle(element.scrollTop, element.clientHeight, HEIGHT),
            },
        });
    }

    function handleTap(event: MouseEvent<SVGSVGElement>) {
        const box = event.currentTarget.getBoundingClientRect();
        const point = {
            x: (event.clientX - box.left) / scale,
            y: (event.clientY - box.top) / scale,
        };

        if (isOverview) {
            setView({ zoom: 1, centre: point });

            return;
        }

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

        const routes = routesNear(point, distance, map, parallelShift);

        if (routes.length > 0) {
            onTapRoutes(routes);
        }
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
                className={cn(
                    'absolute inset-0 flex scheme-dark outline-none focus-visible:ring-[3px] focus-visible:ring-white focus-visible:ring-inset',
                    // A scrollbar changes the size that these two scales come from, so it must not come and go.
                    scale === whole
                        ? 'overflow-hidden'
                        : scale === wide
                          ? 'overflow-x-hidden overflow-y-scroll'
                          : 'overflow-auto',
                )}
            >
                {scale > 0 && (
                    <svg
                        role="img"
                        aria-label={t(
                            'Map of Göteborg. :claimed of :count routes claimed. Use the Routes tab to choose a route.',
                            { claimed: owners.size, count: map.routes.length },
                        )}
                        width={WIDTH * scale}
                        height={HEIGHT * scale}
                        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
                        onClick={handleTap}
                        className="m-auto shrink-0 select-none"
                    >
                        <Land map={map} />
                        {!isOverview && <AreaLabels />}
                        {map.routes.map((route) => (
                            <RouteMarks
                                key={route.id}
                                route={route}
                                map={map}
                                parallelShift={parallelShift}
                                isSelected={route.id === selectedRouteId}
                                isNew={newRoutes.has(route.id)}
                            />
                        ))}
                        {map.routes.map((route) => (
                            <RouteShape
                                key={route.id}
                                route={route}
                                map={map}
                                parallelShift={parallelShift}
                                isOverview={isOverview}
                                owner={owners.get(route.id)}
                                isClosed={isClosedForAll(
                                    route,
                                    owners,
                                    game,
                                    rules,
                                )}
                                isClaimable={claimable.has(route.id)}
                            />
                        ))}
                        {trips
                            .filter(({ hasLine }) => hasLine)
                            .map(({ trip }) => (
                                <TripLine key={trip.id} trip={trip} map={map} />
                            ))}
                        {map.stations.map((station) => (
                            <StationMark
                                key={station.id}
                                station={station}
                                isSelected={station.id === selectedStationId}
                            />
                        ))}
                        {!isOverview &&
                            map.stations.map((station) => (
                                <StationName
                                    key={station.id}
                                    station={station}
                                />
                            ))}
                        {map.routes.map((route) => (
                            <RouteBadge
                                key={route.id}
                                route={route}
                                map={map}
                                parallelShift={parallelShift}
                                isOverview={isOverview}
                                owner={owners.get(route.id)}
                                isClosed={isClosedForAll(
                                    route,
                                    owners,
                                    game,
                                    rules,
                                )}
                            />
                        ))}
                        <TripPins trips={trips} map={map} scale={scale} />
                    </svg>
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
