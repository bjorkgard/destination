import { Map as MapLibreMap } from 'maplibre-gl';
import { VERTICAL_FOV } from './camera';
import type { Box, FlightGeometry, FlightPath } from './flight';
import { flightCamera } from './flight';
import { createFpsWatch, restartWhenShown } from './gates';
import type { Point } from './geo';
import { project, unproject } from './geo';
import { landmarkModels } from './landmarks';
import { setUpMapLibre, TILES } from './scene';
import { cityStyle, PALETTES, STYLE_IMAGES, styleImage } from './style';
import { vehicleLayer } from './vehicle-layer';
import { outAndBack } from './vehicles';

export type FlightOptions = {
    path: FlightPath;
    geometry: FlightGeometry;
    /** The length of the route in cars, which sets the length of the flight. */
    cars: number;
    /** The first frame is drawn. */
    onReady: () => void;
    /** Too slow, a tile failed or WebGL was lost. The caller shows the poster instead. */
    onFail: () => void;
    /** The camera has pulled back and holds over the whole route. */
    onEnd: () => void;
};

export type FlightScene = {
    setPaused: (isPaused: boolean) => void;
    replay: () => void;
    dispose: () => void;
};

/** Flights are always at dusk. */
const PHASE = 'dusk';

const MAX_STEP = 0.1;

/** Buildings lower than this never stand between the camera and the route, and are not looked at. */
const LOW_BUILDING = 8;

/** Metres around the target within which buildings are looked at, and how often the list is made again. */
const NEAR = 400;
const INDEX_EVERY = 1000;

/** Only the flight's routes are drawn, so the rest of the network stays unlit. */
function routeFeatures(path: FlightPath): GeoJSON.FeatureCollection {
    const styles = getComputedStyle(document.documentElement);

    return {
        type: 'FeatureCollection',
        features: path.segments.map((segment) => ({
            type: 'Feature' as const,
            properties: {
                color: styles
                    .getPropertyValue(`--color-type-${segment.type ?? 'any'}`)
                    .trim(),
                offset: 0,
            },
            geometry: {
                type: 'LineString' as const,
                coordinates: segment.points.map(([x, y]) => unproject(x, y)),
            },
        })),
    };
}

/** The bounding box of a building in metres, from the tiles. */
function boxOf(feature: GeoJSON.Feature): Box | null {
    const height = Number(feature.properties?.height ?? 0);
    const rings =
        feature.geometry.type === 'Polygon'
            ? feature.geometry.coordinates
            : feature.geometry.type === 'MultiPolygon'
              ? feature.geometry.coordinates.flat()
              : [];
    const points = rings.flat().map(([lon, lat]) => project(lon, lat));

    if (points.length === 0) {
        return null;
    }

    return {
        minX: Math.min(...points.map(([x]) => x)),
        minY: Math.min(...points.map(([, y]) => y)),
        maxX: Math.max(...points.map(([x]) => x)),
        maxY: Math.max(...points.map(([, y]) => y)),
        top: height,
    };
}

/** Flies the camera along a seat's longest route over the city at dusk, with one vehicle on each of its routes. */
export function startFlight(
    container: HTMLElement,
    options: FlightOptions,
): FlightScene {
    setUpMapLibre();

    const { path, geometry, cars } = options;
    const map = new MapLibreMap({
        container,
        style: cityStyle(TILES, PHASE, routeFeatures(path)),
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
        path.segments.flatMap((segment) =>
            segment.vehicle === null
                ? []
                : [
                      outAndBack(
                          segment.vehicle,
                          segment.type ?? 'any',
                          [segment.id],
                          segment.points,
                          1,
                      ),
                  ],
        ),
        PALETTES[PHASE],
        landmarkModels(geometry, PALETTES[PHASE]),
    );
    const camera = flightCamera(path, cars);
    const watch = createFpsWatch();
    let stopWatchingVisibility = () => {};
    let seconds = 0;
    let last: number | null = null;
    let frame = 0;
    let isPaused = false;
    let isReady = false;
    let hasEnded = false;
    let hasFailed = false;
    let boxes: Box[] = [];
    let indexedAt = -Infinity;

    map.setVerticalFieldOfView(VERTICAL_FOV);
    map.setMissingStyleImageResolver((id) => {
        if (STYLE_IMAGES.includes(id) && !map.hasImage(id)) {
            map.addImage(id, styleImage(PALETTES[PHASE], id));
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

    const groundAt = ([x, y]: Point) =>
        map.queryTerrainElevation(unproject(x, y)) ?? 0;

    // shortcut: boxes come from the loaded tiles once a second, with their height over the ground they stand on taken as
    // over the ground at the camera; enough to clear streets of buildings, not a full line-of-sight model.
    const indexBuildings = (now: number, near: Point) => {
        if (now - indexedAt < INDEX_EVERY) {
            return;
        }

        indexedAt = now;
        boxes = map
            .querySourceFeatures('city', {
                sourceLayer: 'buildings',
                filter: [
                    '>=',
                    ['coalesce', ['get', 'height'], 0],
                    LOW_BUILDING,
                ],
            })
            .flatMap((feature) => boxOf(feature) ?? [])
            .filter(
                (box) =>
                    box.maxX > near[0] - NEAR &&
                    box.minX < near[0] + NEAR &&
                    box.maxY > near[1] - NEAR &&
                    box.minY < near[1] + NEAR,
            );
    };

    const show = (step: number, now: number) => {
        const { clientWidth, clientHeight } = map.getCanvas();
        const pose = camera.at(
            seconds,
            step,
            groundAt,
            boxes,
            clientWidth / Math.max(clientHeight, 1),
        );

        indexBuildings(now, project(pose.lon, pose.lat));
        vehicles.update(seconds);
        map.jumpTo(
            map.calculateCameraOptionsFromCameraLngLatAltRotation(
                [pose.lon, pose.lat],
                pose.altitude,
                pose.bearing,
                pose.pitch,
            ),
        );

        if (!hasEnded && seconds >= camera.seconds) {
            hasEnded = true;
            options.onEnd();
        }
    };

    const tick = (now: number) => {
        frame = requestAnimationFrame(tick);
        const step =
            last === null ? 0 : Math.min((now - last) / 1000, MAX_STEP);
        last = now;
        seconds += step;
        show(step, now);
    };

    const play = () => {
        last = null;
        watch.restart();
        frame = requestAnimationFrame(tick);
    };

    map.once('load', () => {
        map.addLayer(vehicles.layer);
        show(0, performance.now());
        map.once('idle', () => {
            if (hasFailed) {
                return;
            }

            isReady = true;
            options.onReady();
            // A paused flight draws only when a tile arrives; those frames say nothing about speed.
            map.on(
                'render',
                () => !isPaused && watch.frame(performance.now()) && fail(),
            );
            stopWatchingVisibility = restartWhenShown(watch);

            if (!isPaused) {
                play();
            }
        });
    });

    return {
        setPaused(next) {
            if (next === isPaused) {
                return;
            }

            isPaused = next;
            cancelAnimationFrame(frame);

            if (!isPaused && isReady) {
                play();
            }
        },
        replay() {
            seconds = 0;
            hasEnded = false;
            camera.reset();
            show(0, performance.now());
        },
        dispose() {
            cancelAnimationFrame(frame);
            stopWatchingVisibility();
            map.remove();
        },
    };
}
