import 'maplibre-gl/dist/maplibre-gl.css';
import { addProtocol, Map as MapLibreMap, setWorkerUrl } from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import { Protocol } from 'pmtiles';
import boardUrl from '../../../maps/goteborg.json?url';
import geometryUrl from '../../../maps/goteborg-geometry.json?url';
import { cameraAt, keyframes, VERTICAL_FOV } from './camera';
import { createFpsWatch, restartWhenShown } from './gates';
import type { CityGeometry } from './geo';
import {
    cityStyle,
    paintPhase,
    PALETTES,
    STYLE_IMAGES,
    styleImage,
} from './style';
import type { LightPhase } from './sun';
import { lightPhase, sunElevation } from './sun';
import { landmarkModels } from './landmarks';
import type { LivePositions, LiveVehicle } from './live';
import { isLive, liveRoutes, placeLive, POLL_EVERY, takenAt } from './live';
import { vehicleLayer } from './vehicle-layer';
import { buildLoops } from './vehicles';
import { positions } from '@/routes/city';

export type CityOptions = {
    /** A fixed light, for the stills. By default the light follows the sun. */
    phase?: LightPhase;
    /** Stays at the first moment of the loop, for the stills. */
    isFrozen?: boolean;
    /** West, south, east, north: looks straight down on this box, without the route lines, for the flight previews. */
    top?: [number, number, number, number];
    /** The first frame is drawn and every tile it needs has loaded. */
    onReady: () => void;
    /** Too slow, a tile failed or WebGL was lost. The caller shows the still again. */
    onFail: () => void;
    /** Whether live trams and ferries are shown, told when it changes. */
    onLive?: (isLive: boolean) => void;
};

export type CityScene = {
    setPaused: (isPaused: boolean) => void;
    dispose: () => void;
};

/** Where the tile files are served, as static files that answer range requests. */
export const TILES = `${window.location.origin}/maps`;

/** Metres the camera keeps above the ground under it: more than the tallest building in the tiles (250 m). */
const CLEARANCE = 260;

const LIGHT_CHECK = 60_000;
const LIGHT_EASE = 10_000;

const LIVE_CHECK = 1000;

/** The longest step the clock takes in one frame, so that a hidden tab or a slow frame never makes it jump. */
const MAX_STEP = 0.1;

let isSetUp = false;

type Board = { routes: { id: string; type: string | null }[] };

async function json<T>(url: string): Promise<T> {
    const response = await fetch(url);

    if (!response.ok) {
        throw new Error(`${url}: HTTP ${response.status}`);
    }

    return response.json() as Promise<T>;
}

/** The tram and ferry lines of the board in the colours of their types. Parallel routes are drawn side by side. */
function routeFeatures(
    geometry: CityGeometry,
    board: Board,
): GeoJSON.FeatureCollection {
    const styles = getComputedStyle(document.documentElement);

    return {
        type: 'FeatureCollection',
        features: board.routes.flatMap((route) => {
            const line = geometry.routes[route.id];

            if (!line || line.kind === 'straight') {
                return [];
            }

            return [
                {
                    type: 'Feature' as const,
                    properties: {
                        color: styles
                            .getPropertyValue(
                                `--color-type-${route.type ?? 'any'}`,
                            )
                            .trim(),
                        offset: route.id.endsWith('-a')
                            ? -2.5
                            : route.id.endsWith('-b')
                              ? 2.5
                              : 0,
                    },
                    geometry: {
                        type: 'LineString' as const,
                        coordinates: line.coordinates,
                    },
                },
            ];
        }),
    };
}

/** MapLibre's worker and the protocol of the tile files, once per page. */
export function setUpMapLibre(): void {
    if (!isSetUp) {
        setWorkerUrl(workerUrl);
        addProtocol('pmtiles', new Protocol().tile);
        isSetUp = true;
    }
}

/** Builds the moving city in a container. Resolves once the map exists; onReady tells when it can be shown. */
export async function startCity(
    container: HTMLElement,
    options: CityOptions,
): Promise<CityScene> {
    setUpMapLibre();

    const [geometry, board] = await Promise.all([
        json<CityGeometry>(geometryUrl),
        json<Board>(boardUrl),
    ]);
    const loop = keyframes(geometry);
    let phase = options.phase ?? lightPhase(sunElevation(new Date()));
    const map = new MapLibreMap({
        container,
        style: cityStyle(
            TILES,
            phase,
            options.top
                ? { type: 'FeatureCollection', features: [] }
                : routeFeatures(geometry, board),
        ),
        interactive: false,
        attributionControl: false,
        maxPitch: 85,
        fadeDuration: 0,
        pixelRatio: Math.min(window.devicePixelRatio, 1.5),
        canvasContextAttributes: {
            antialias: true,
            powerPreference: 'high-performance',
        },
    });
    const vehicles = vehicleLayer(
        map,
        buildLoops(geometry),
        PALETTES[phase],
        landmarkModels(geometry, PALETTES[phase]),
    );
    let seconds = 0;
    let isPaused = false;
    let isReady = false;
    let hasFailed = false;
    let frame = 0;
    let last: number | null = null;
    let lightTimer = 0;
    let ease: { from: LightPhase; to: LightPhase; start: number } | null = null;
    let pollTimer = 0;
    let liveTimer = 0;
    let isDisposed = false;
    let isShowingLive = false;
    let live: { taken: number | null; vehicles: LiveVehicle[] } = {
        taken: null,
        vehicles: [],
    };

    map.setVerticalFieldOfView(VERTICAL_FOV);
    map.setMissingStyleImageResolver((id) => {
        if (STYLE_IMAGES.includes(id) && !map.hasImage(id)) {
            map.addImage(id, styleImage(PALETTES[phase], id));
        }
    });

    const fail = () => {
        if (!hasFailed) {
            hasFailed = true;
            options.onFail();
        }
    };

    map.on('error', fail);
    map.on('webglcontextlost', fail);

    /** The camera and the vehicles at the clock's time. The camera never goes lower than CLEARANCE over the ground. */
    const show = () => {
        if (options.top) {
            vehicles.update(seconds);
            map.jumpTo({
                ...map.cameraForBounds(options.top, { pitch: 0, bearing: 0 }),
                pitch: 0,
            });

            return;
        }

        const pose = cameraAt(loop, seconds);
        const ground = map.queryTerrainElevation([pose.lon, pose.lat]) ?? 0;

        vehicles.update(seconds);
        map.jumpTo(
            map.calculateCameraOptionsFromCameraLngLatAltRotation(
                [pose.lon, pose.lat],
                Math.max(pose.altitude, ground + CLEARANCE),
                pose.bearing,
                pose.pitch,
            ),
        );
    };

    const tick = (now: number) => {
        frame = requestAnimationFrame(tick);
        seconds += last === null ? 0 : Math.min((now - last) / 1000, MAX_STEP);
        last = now;

        if (ease) {
            const progress = Math.min((now - ease.start) / LIGHT_EASE, 1);
            vehicles.paint(PALETTES[ease.to], progress, PALETTES[ease.from]);
            ease = progress < 1 ? ease : null;
        }

        show();
    };

    const watch = createFpsWatch();

    const play = () => {
        last = null;
        watch.restart();
        frame = requestAnimationFrame(tick);
    };

    let stopWatchingVisibility = () => {};
    const routes = liveRoutes(geometry, board.routes);

    /** Live vehicles while the newest positions are under 30 s old, otherwise the loops. */
    const checkLive = () => {
        const next = isLive(live.taken, Date.now());

        if (next !== isShowingLive) {
            isShowingLive = next;
            vehicles.setLive(next ? live.vehicles : null);
            options.onLive?.(next);
        }
    };

    /** New positions, asked only while the city is seen and moving. A failed ask leaves the last ones to age. */
    const poll = async () => {
        if (document.hidden || isPaused) {
            return;
        }

        try {
            const answer = await json<LivePositions>(positions.url());

            if (isDisposed) {
                return;
            }

            live = {
                taken: takenAt(answer, Date.now()),
                vehicles: placeLive(answer.vehicles, routes),
            };

            if (isShowingLive && isLive(live.taken, Date.now())) {
                vehicles.setLive(live.vehicles);
            }

            checkLive();
        } catch {
            // The city runs its loops; the next ask may do better.
        }
    };

    const followSun = () => {
        const next = lightPhase(sunElevation(new Date()));

        if (next !== phase) {
            ease = { from: phase, to: next, start: performance.now() };
            phase = next;
            paintPhase(map, next);
        }
    };

    const start = () => {
        if (hasFailed) {
            return;
        }

        isReady = true;
        options.onReady();

        if (options.isFrozen) {
            return;
        }

        // A paused city draws only when a tile arrives; those frames say nothing about speed.
        map.on(
            'render',
            () => !isPaused && watch.frame(performance.now()) && fail(),
        );
        stopWatchingVisibility = restartWhenShown(watch);

        if (!options.phase) {
            lightTimer = window.setInterval(followSun, LIGHT_CHECK);
        }

        void poll();
        pollTimer = window.setInterval(() => void poll(), POLL_EVERY);
        liveTimer = window.setInterval(checkLive, LIVE_CHECK);

        if (!isPaused) {
            play();
        }
    };

    map.once('load', () => {
        map.addLayer(vehicles.layer);
        show();
        // The terrain arrives after the first frame: place the camera, landmarks and vehicles on it again, and only
        // call the city ready (and freeze a still) once that frame is drawn.
        map.once('idle', () => {
            show();
            map.once('idle', start);
            map.triggerRepaint();
        });
    });

    return {
        setPaused(next) {
            if (next === isPaused || options.isFrozen) {
                return;
            }

            isPaused = next;
            cancelAnimationFrame(frame);

            if (!isPaused && isReady) {
                play();
            }
        },
        dispose() {
            isDisposed = true;
            cancelAnimationFrame(frame);
            window.clearInterval(pollTimer);
            window.clearInterval(liveTimer);
            stopWatchingVisibility();
            window.clearInterval(lightTimer);
            map.remove();
        },
    };
}
