import type { CustomLayerInterface, Map as MapLibreMap } from 'maplibre-gl';
import { MercatorCoordinate } from 'maplibre-gl';
import * as THREE from 'three';
import { ORIGIN, unproject } from './geo';
import type { landmarkModels } from './landmarks';
import type { LiveVehicle } from './live';
import type { Palette } from './style';
import type { Loop } from './vehicles';
import { pointAt } from './vehicles';

/** Metres between the joints of a tram. Our own design, no real vehicle. */
const TRAM = [8.2, 5.4, 7.2, 5.4, 8.2];
const TRAM_LENGTH = TRAM.reduce((sum, length) => sum + length, 0);
const TRAM_WIDTH = 2.65;
const TRAM_HEIGHT = 3.3;
const FERRY = { length: 34, width: 9, height: 2.4, cabin: 20 };

/** Metres a second, and metres between two vehicles on a line. */
const SPEED = { tram: 11, ferry: 7 };
const SPACING = { tram: 900, ferry: 1300 };

/** Metres to the right of the line, so that vehicles meeting each other pass side by side. */
const KEEP_RIGHT = { tram: 1.7, ferry: 14 };

type Vehicle = { loop: Loop; start: number };

/** The most live vehicles drawn: the positions endpoint sends no more. */
const LIVE_MAX = 200;

/**
 * The trams, ferries and landmark models, drawn by Three.js inside MapLibre (MapLibre owns the camera). Each tram is
 * five boxes in the colour of its line with a band of windows; each ferry a hull and a cabin.
 */
export function vehicleLayer(
    map: MapLibreMap,
    loops: Loop[],
    palette: Palette,
    landmarks: ReturnType<typeof landmarkModels>,
) {
    const vehicles: Vehicle[] = loops.flatMap((loop) => {
        const count =
            loop.count ??
            Math.max(2, Math.round(loop.length / SPACING[loop.kind]));

        return Array.from({ length: count }, (_, i) => ({
            loop,
            start: (i * loop.length) / count,
        }));
    });
    const trams = vehicles.filter((vehicle) => vehicle.loop.kind === 'tram');
    const ferries = vehicles.filter((vehicle) => vehicle.loop.kind === 'ferry');
    const sections = trams.length * TRAM.length;

    const scene = new THREE.Scene();
    const ambient = new THREE.AmbientLight(palette.vehicles.ambient, 1.6);
    const sun = new THREE.DirectionalLight(palette.vehicles.sun, 1.4);
    sun.position.set(-0.5, -0.4, 1);
    scene.add(ambient, sun, landmarks.group);

    // One unit box standing on the ground, scaled per section.
    const box = new THREE.BoxGeometry(1, 1, 1).translate(0, 0, 0.5);
    const band = new THREE.BoxGeometry(0.97, 1.02, 0.28).translate(0, 0, 0.62);
    const bodies = new THREE.InstancedMesh(
        box,
        new THREE.MeshLambertMaterial(),
        sections + ferries.length * 2,
    );
    const windowMaterial = new THREE.MeshBasicMaterial({
        color: palette.vehicles.windows,
    });
    const windows = new THREE.InstancedMesh(
        band,
        windowMaterial,
        sections + ferries.length,
    );
    const white = new THREE.Color('#f4f1ea');

    trams.forEach((vehicle, i) => {
        const colour = new THREE.Color(
            cssColour(`--color-type-${vehicle.loop.type}`),
        );
        TRAM.forEach((_, k) => bodies.setColorAt(i * TRAM.length + k, colour));
    });
    ferries.forEach((_, i) => {
        bodies.setColorAt(
            sections + i * 2,
            new THREE.Color(cssColour('--color-type-ferry')),
        );
        bodies.setColorAt(sections + i * 2 + 1, white);
    });
    // The live vehicles, drawn instead of the loops while there are fresh positions. A tram takes the most parts.
    const liveBodies = new THREE.InstancedMesh(
        box,
        new THREE.MeshLambertMaterial(),
        LIVE_MAX * TRAM.length,
    );
    const liveWindows = new THREE.InstancedMesh(
        band,
        windowMaterial,
        LIVE_MAX * TRAM.length,
    );
    let live: LiveVehicle[] | null = null;

    // The colours exist before the first frame, so the material is built with them.
    liveBodies.setColorAt(0, white);
    liveBodies.visible = false;
    liveWindows.visible = false;

    for (const mesh of [bodies, windows, liveBodies, liveWindows]) {
        mesh.frustumCulled = false;
        scene.add(mesh);
    }

    const origin = MercatorCoordinate.fromLngLat([ORIGIN.lon, ORIGIN.lat], 0);
    const scale = origin.meterInMercatorCoordinateUnits();
    // Local metres east, north and up, to MapLibre's Mercator world.
    const toWorld = new THREE.Matrix4()
        .makeTranslation(origin.x, origin.y, 0)
        .scale(new THREE.Vector3(scale, -scale, scale));
    const camera = new THREE.Camera();
    const matrix = new THREE.Matrix4();
    const rotation = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 0, 1);
    let renderer: THREE.WebGLRenderer | null = null;

    const place = (
        mesh: THREE.InstancedMesh,
        index: number,
        x: number,
        y: number,
        z: number,
        yaw: number,
        size: [number, number, number],
    ) => {
        rotation.setFromAxisAngle(up, yaw);
        matrix.compose(
            new THREE.Vector3(x, y, z),
            rotation,
            new THREE.Vector3(...size),
        );
        mesh.setMatrixAt(index, matrix);
    };

    /** Where a vehicle is along its loop, kept to the right, and the way it faces. */
    const at = (loop: Loop, distance: number, length: number) => {
        const front = pointAt(loop, distance + length / 2);
        const back = pointAt(loop, distance - length / 2);
        const yaw = Math.atan2(front.y - back.y, front.x - back.x);
        const right = KEEP_RIGHT[loop.kind];

        return {
            x: (front.x + back.x) / 2 + Math.sin(yaw) * right,
            y: (front.y + back.y) / 2 - Math.cos(yaw) * right,
            yaw,
        };
    };

    /** Stands every live vehicle where it is: a tram's parts in a straight row, a ferry's hull and cabin. */
    const placeLive = (vehicles: LiveVehicle[]) => {
        let body = 0;
        let pane = 0;

        for (const { kind, x, y, yaw } of vehicles) {
            if (kind === 'ferry') {
                place(liveBodies, body++, x, y, 0, yaw, [
                    FERRY.length,
                    FERRY.width,
                    FERRY.height,
                ]);
                place(liveBodies, body++, x, y, FERRY.height, yaw, [
                    FERRY.cabin,
                    FERRY.width - 2,
                    2.8,
                ]);
                place(liveWindows, pane++, x, y, FERRY.height, yaw, [
                    FERRY.cabin,
                    FERRY.width - 2,
                    2.8,
                ]);
                continue;
            }

            const ground = map.queryTerrainElevation(unproject(x, y)) ?? 0;
            let along = -TRAM_LENGTH / 2;

            for (const length of TRAM) {
                const middle = along + length / 2;
                const size: [number, number, number] = [
                    length - 0.3,
                    TRAM_WIDTH,
                    TRAM_HEIGHT - 0.4,
                ];
                const [sx, sy] = [
                    x + Math.cos(yaw) * middle,
                    y + Math.sin(yaw) * middle,
                ];
                place(liveBodies, body++, sx, sy, ground + 0.4, yaw, size);
                place(liveWindows, pane++, sx, sy, ground + 0.4, yaw, size);
                along += length;
            }
        }

        liveBodies.count = body;
        liveWindows.count = pane;
        liveBodies.instanceMatrix.needsUpdate = true;
        liveWindows.instanceMatrix.needsUpdate = true;
    };

    const layer: CustomLayerInterface = {
        id: 'vehicles',
        type: 'custom',
        renderingMode: '3d',
        onAdd(_, gl) {
            renderer = new THREE.WebGLRenderer({
                canvas: map.getCanvas(),
                context: gl,
            });
            renderer.autoClear = false;
        },
        render(_, options) {
            camera.projectionMatrix = new THREE.Matrix4()
                .fromArray(options.defaultProjectionData.mainMatrix)
                .multiply(toWorld);
            renderer!.resetState();
            renderer!.render(scene, camera);
        },
        onRemove() {
            renderer?.dispose();
        },
    };

    return {
        layer,
        /** Moves every vehicle to where it is after a number of seconds. */
        update(seconds: number): void {
            landmarks.update(
                (lon, lat) => map.queryTerrainElevation([lon, lat]) ?? 0,
            );

            if (live) {
                placeLive(live);

                return;
            }

            trams.forEach(({ loop, start }, i) => {
                let distance = start + seconds * SPEED.tram;
                const centre = at(loop, distance - TRAM[0] / 2, TRAM[0]);
                const [lon, lat] = unproject(centre.x, centre.y);
                const ground = map.queryTerrainElevation([lon, lat]) ?? 0;

                TRAM.forEach((length, k) => {
                    const section = at(
                        loop,
                        distance - length / 2,
                        length - 0.3,
                    );
                    place(
                        bodies,
                        i * TRAM.length + k,
                        section.x,
                        section.y,
                        ground + 0.4,
                        section.yaw,
                        [length - 0.3, TRAM_WIDTH, TRAM_HEIGHT - 0.4],
                    );
                    place(
                        windows,
                        i * TRAM.length + k,
                        section.x,
                        section.y,
                        ground + 0.4,
                        section.yaw,
                        [length - 0.3, TRAM_WIDTH, TRAM_HEIGHT - 0.4],
                    );
                    distance -= length;
                });
            });
            ferries.forEach(({ loop, start }, i) => {
                const hull = at(
                    loop,
                    start + seconds * SPEED.ferry,
                    FERRY.length,
                );
                place(bodies, sections + i * 2, hull.x, hull.y, 0, hull.yaw, [
                    FERRY.length,
                    FERRY.width,
                    FERRY.height,
                ]);
                place(
                    bodies,
                    sections + i * 2 + 1,
                    hull.x,
                    hull.y,
                    FERRY.height,
                    hull.yaw,
                    [FERRY.cabin, FERRY.width - 2, 2.8],
                );
                place(
                    windows,
                    sections + i,
                    hull.x,
                    hull.y,
                    FERRY.height,
                    hull.yaw,
                    [FERRY.cabin, FERRY.width - 2, 2.8],
                );
            });
            bodies.instanceMatrix.needsUpdate = true;
            windows.instanceMatrix.needsUpdate = true;
        },
        /** Live vehicles instead of the loops, or null for the loops again. */
        setLive(vehicles: LiveVehicle[] | null): void {
            live = vehicles?.slice(0, LIVE_MAX) ?? null;
            bodies.visible = live === null;
            windows.visible = live === null;
            liveBodies.visible = live !== null;
            liveWindows.visible = live !== null;

            let body = 0;

            for (const { kind, type } of live ?? []) {
                if (kind === 'ferry') {
                    liveBodies.setColorAt(
                        body++,
                        new THREE.Color(cssColour('--color-type-ferry')),
                    );
                    liveBodies.setColorAt(body++, white);
                } else {
                    const colour = new THREE.Color(
                        cssColour(`--color-type-${type}`),
                    );
                    TRAM.forEach(() => liveBodies.setColorAt(body++, colour));
                }
            }

            liveBodies.instanceColor!.needsUpdate = true;
        },
        /** The light on the vehicles, eased by the caller. */
        paint(next: Palette, progress: number, from: Palette): void {
            const mix = (a: string, b: string) =>
                new THREE.Color(a).lerp(new THREE.Color(b), progress);
            ambient.color = mix(from.vehicles.ambient, next.vehicles.ambient);
            sun.color = mix(from.vehicles.sun, next.vehicles.sun);
            windowMaterial.color = mix(
                from.vehicles.windows,
                next.vehicles.windows,
            );
            landmarks.paint(next, progress, from);
        },
    };
}

/** A colour token of the app, such as --color-type-1, so the vehicles share the board's colours. */
function cssColour(name: string): string {
    return (
        getComputedStyle(document.documentElement)
            .getPropertyValue(name)
            .trim() || '#8c99a6'
    );
}
