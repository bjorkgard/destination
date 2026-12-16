import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { describe, expect, it } from 'vite-plus/test';
import type { CityGeometry } from './geo';
import { project } from './geo';
import {
    BRIDGE_WATER,
    HIDDEN_FEATURES,
    landmarkModels,
    osmWay,
} from './landmarks';
import { PALETTES } from './style';

const geometry = JSON.parse(
    readFileSync(
        new URL('../../../maps/goteborg-geometry.json', import.meta.url),
        'utf8',
    ),
) as CityGeometry;

/** The river at Älvsborgsbron is under 400 m wide; the bridge itself is 933 m. */
const BRIDGE_SPAN_ON_WATER = 400;

const models = landmarkModels(geometry, PALETTES.day);
models.update(() => 0);
models.group.updateMatrixWorld(true);

/** The box a landmark takes up, in metres east and north of the origin and up from the sea. */
function boxOf(name: string): THREE.Box3 {
    const model = models.group.getObjectByName(name)!;
    model.updateWorldMatrix(true, true);

    return new THREE.Box3().setFromObject(model);
}

function anchor(id: string): THREE.Vector2 {
    const { lon, lat } = geometry.landmarks[id];

    return new THREE.Vector2(...project(lon, lat));
}

describe('landmarkModels', () => {
    it('raises Läppstiftet to 86 m at Lilla Bommen with a red top', () => {
        const box = boxOf('lappstiftet');
        const centre = box.getCenter(new THREE.Vector3());

        expect(box.max.z).toBeCloseTo(86, 0);
        expect(
            new THREE.Vector2(centre.x, centre.y).distanceTo(
                anchor('lappstiftet'),
            ),
        ).toBeLessThan(25);

        const top = models.group.getObjectByName(
            'lappstiftet-top',
        ) as THREE.Mesh<THREE.BufferGeometry, THREE.MeshLambertMaterial>;
        const hsl = top.material.color.getHSL({ h: 0, s: 0, l: 0 });

        expect(Math.min(hsl.h, 1 - hsl.h)).toBeLessThan(0.03);
        expect(hsl.s).toBeGreaterThan(0.5);
    });

    it('stands Masthuggskyrkan on its hill with a 60 m tower above a lower nave', () => {
        models.update(() => 52);
        const box = boxOf('masthuggskyrkan');
        const nave = boxOf('masthuggskyrkan-nave');
        models.update(() => 0);

        expect(box.min.z).toBeCloseTo(52, 0);
        expect(box.max.z - box.min.z).toBeCloseTo(60, 0);
        expect(nave.max.z - nave.min.z).toBeLessThan(35);
        expect(
            new THREE.Vector2(
                box.getCenter(new THREE.Vector3()).x,
                box.getCenter(new THREE.Vector3()).y,
            ).distanceTo(anchor('masthuggskyrkan')),
        ).toBeLessThan(30);
    });

    it('hangs Älvsborgsbron from two 107 m towers 417 m apart, with its deck 45 m over the water', () => {
        const towers = ['alvsborgsbron-tower-0', 'alvsborgsbron-tower-1'].map(
            boxOf,
        );
        const [a, b] = towers.map((box) => box.getCenter(new THREE.Vector3()));

        for (const tower of towers) {
            expect(tower.max.z).toBeCloseTo(107, 0);
        }

        expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeCloseTo(417, -1);

        const middle = new THREE.Vector2((a.x + b.x) / 2, (a.y + b.y) / 2);

        expect(middle.distanceTo(anchor('alvsborgsbron'))).toBeLessThan(40);

        const deck = models.group.getObjectByName('alvsborgsbron-deck')!;
        const down = new THREE.Raycaster(
            new THREE.Vector3(middle.x, middle.y, 200),
            new THREE.Vector3(0, 0, -1),
        );
        const [hit] = down.intersectObject(deck);

        expect(hit.point.z).toBeGreaterThanOrEqual(45);
        expect(hit.point.z).toBeLessThan(52);
        expect(boxOf('alvsborgsbron-cables').max.z).toBeGreaterThan(100);
    });

    it('stays below the clearance the camera keeps over the ground', () => {
        expect(new THREE.Box3().setFromObject(models.group).max.z).toBeLessThan(
            260,
        );
    });

    it('hides the extrusions the models replace, by their OpenStreetMap ways, and no road', () => {
        for (const id of ['lappstiftet', 'masthuggskyrkan']) {
            const way = Number(geometry.landmarks[id].source.split('/').pop());

            expect(HIDDEN_FEATURES).toContain(osmWay(way));
        }

        expect(osmWay(175648796)).toBe(35184547737628);
        // Västerleden's ways run on past the bridge, onto Dag Hammarskjöldsleden and the ramps.
        expect(HIDDEN_FEATURES).not.toContain(osmWay(4303418));
        expect(HIDDEN_FEATURES).not.toContain(osmWay(4330868));
    });

    it('covers the roads only on the water under Älvsborgsbron, in a narrow strip', () => {
        const corners = BRIDGE_WATER.coordinates[0].map(([lon, lat]) =>
            project(lon, lat),
        );
        const side = (a: number, b: number) =>
            Math.hypot(
                corners[a][0] - corners[b][0],
                corners[a][1] - corners[b][1],
            );
        const bridge = anchor('alvsborgsbron');
        const centre = corners
            .slice(0, 4)
            .reduce(([x, y], [px, py]) => [x + px / 4, y + py / 4], [0, 0]);

        expect(corners).toHaveLength(5);
        expect(side(1, 2)).toBeCloseTo(40, -1);
        expect(side(0, 1)).toBeGreaterThan(300);
        expect(side(0, 1)).toBeLessThan(BRIDGE_SPAN_ON_WATER);
        expect(
            Math.hypot(centre[0] - bridge.x, centre[1] - bridge.y),
        ).toBeLessThan(80);
    });

    it('hides an id only where its other buildings are drawn again, once, at every tile zoom that carries it', () => {
        const fixture = JSON.parse(
            readFileSync(
                new URL(
                    '../../../../tests/Fixtures/maps/landmark-buildings.json',
                    import.meta.url,
                ),
                'utf8',
            ),
        ) as {
            tiles: Record<
                string,
                Record<string, { type: string; parts: [number, number][] }[]>
            >;
        };
        const redrawn = JSON.parse(
            readFileSync(
                new URL(
                    '../../../maps/masthugget-towers.json',
                    import.meta.url,
                ),
                'utf8',
            ),
        ) as GeoJSON.FeatureCollection<
            GeoJSON.Polygon,
            { minzoom: number; maxzoom: number }
        >;
        const boxes = [
            'lappstiftet',
            'masthuggskyrkan',
            'alvsborgsbron-tower-0',
            'alvsborgsbron-tower-1',
        ].map(boxOf);
        const nearAModel = ([lon, lat]: [number, number]) => {
            const [x, y] = project(lon, lat);

            return boxes.some(
                (box) =>
                    box.distanceToPoint(new THREE.Vector3(x, y, box.min.z)) <=
                    60,
            );
        };
        const metresApart = (a: [number, number], b: [number, number]) => {
            const [ax, ay] = project(...a);
            const [bx, by] = project(...b);

            return Math.hypot(ax - bx, ay - by);
        };
        const centre = (ring: GeoJSON.Position[]) =>
            ring
                .slice(1)
                .reduce(
                    ([x, y], [px, py]) => [
                        x + px / (ring.length - 1),
                        y + py / (ring.length - 1),
                    ],
                    [0, 0],
                ) as [number, number];
        /** The building drawn again from the fixture for a part at a tile zoom, if any. */
        const redrawnAt = (part: [number, number], zoom: number) =>
            redrawn.features.find(
                (feature) =>
                    zoom >= feature.properties.minzoom &&
                    zoom < feature.properties.maxzoom &&
                    metresApart(centre(feature.geometry.coordinates[0]), part) <
                        15,
            );

        for (const id of HIDDEN_FEATURES) {
            const way = String(id - osmWay(0));
            const zooms = Object.entries(fixture.tiles).filter(
                ([, ways]) => way in ways,
            );

            expect(zooms.length, `way ${way} in the fixture`).toBeGreaterThan(
                0,
            );

            for (const [zoom, ways] of zooms) {
                for (const piece of ways[way]) {
                    for (const part of piece.parts) {
                        expect(
                            nearAModel(part) ||
                                redrawnAt(part, Number(zoom)) !== undefined,
                            `way ${way} at z${zoom}: part at ${part.join(', ')} is a model or drawn again`,
                        ).toBe(true);
                    }
                }
            }
        }

        // Never drawn twice: where a building is drawn again, the tiles do not carry it on its own.
        for (const feature of redrawn.features) {
            const way = String(Number(feature.id) - osmWay(0));

            for (
                let zoom = feature.properties.minzoom;
                zoom < feature.properties.maxzoom;
                zoom++
            ) {
                expect(
                    fixture.tiles[zoom]?.[way],
                    `way ${way} at z${zoom}`,
                ).toBeUndefined();
            }
        }

        // The towers beside Masthuggskyrkan are never hidden themselves.
        expect(HIDDEN_FEATURES).not.toContain(osmWay(30392445));
        expect(HIDDEN_FEATURES).not.toContain(osmWay(72231321));
    });
});
