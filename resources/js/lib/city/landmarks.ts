import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { CityGeometry, Point } from './geo';
import { project } from './geo';
import type { Palette } from './style';

/**
 * The id Protomaps gives a feature drawn from an OpenStreetMap way: the way's id plus 2^45. Read from the tiles,
 * where Läppstiftet (way 175648796) and Masthuggskyrkan (way 28562919) carry exactly these ids.
 */
export const osmWay = (id: number): number => 2 ** 45 + id;

/**
 * Buildings the models replace, so nothing is drawn twice: Läppstiftet (the building and its tower part),
 * Masthuggskyrkan, and Älvsborgsbron's two towers, which OpenStreetMap maps as 107 m buildings with their parts.
 * Roads are not hidden by id: Protomaps merges a road's pieces into one feature that runs on far past a landmark.
 * Only ids that are the landmark alone in every tile that carries them (tested against the tiles): in the tiles of
 * zoom 12 to 14 Masthuggskyrkan is merged with two towers nearby, so it is hidden there only because masthugget-towers.json draws the towers again.
 */
export const HIDDEN_FEATURES = [
    175648796, 1589919338, 28562919, 1244572188, 1244572189, 1244572190,
    1244572191, 1244572192, 1244572193, 1244572194, 1356632936,
    // Masthuggskyrkan in the tiles of zoom 12 to 14, merged with two towers that masthugget-towers.json draws again.
    28562918,
].map(osmWay);

/** Metres east and north of a landmark's anchor: the tower of Läppstiftet, from its OpenStreetMap outline. */
const LAPPSTIFTET_TOWER: Point[] = [
    [-1.5, -19],
    [-6.1, -7.6],
    [-21.1, 3],
    [-20.5, 16.3],
    [-9.3, 22.5],
    [11.3, 9.7],
    [21.2, -11.8],
    [12.9, -22.7],
    [-0.4, -21.6],
];

/** Where Västerleden leaves the land at either end of Älvsborgsbron (OpenStreetMap ways 4303418 and 4330868). */
const BRIDGE_ENDS: [Point, Point] = [
    [11.899167, 57.694656],
    [11.903857, 57.687119],
];

/**
 * The water under Älvsborgsbron's deck, 40 m wide, from shore to shore, in longitude and latitude. Drawn as water over
 * the roads, it hides the carriageways the deck replaces, which lie flat on the water, and nothing on land. Hiding by
 * id would not do: Protomaps merges a road's bridges into one feature, so Västerleden's other bridges would go too.
 * The shores are where the water layer of the tiles starts and ends along the bridge, 2 m inside.
 */
export const BRIDGE_WATER: GeoJSON.Polygon = (() => {
    const [north, south] = BRIDGE_ENDS;
    const metres = 111_320;
    const east = metres * Math.cos((north[1] * Math.PI) / 180);
    const [dx, dy] = [
        (south[0] - north[0]) * east,
        (south[1] - north[1]) * metres,
    ];
    const length = Math.hypot(dx, dy);
    const [ux, uy] = [dx / length, dy / length];
    // Metres along the bridge from its north end, and across it.
    const at = (along: number, across: number) => [
        north[0] + (ux * along - uy * across) / east,
        north[1] + (uy * along + ux * across) / metres,
    ];
    const ring = [at(236, -20), at(580, -20), at(586, 20), at(224, 20)];

    return { type: 'Polygon', coordinates: [[...ring, ring[0]]] };
})();

/** Älvsborgsbron: 417 m between the towers, 107 m high, the deck 45 m over the water. */
const BRIDGE = {
    span: 417,
    tower: 107,
    deck: 45,
    width: 24,
    side: 180,
    /** The height of the deck where it meets the land: the north end runs into the rock at Röda sten (34 m). */
    ends: { north: 32, south: 15 },
};

const COLOURS = {
    lappstiftetWhite: '#efece6',
    lappstiftetRed: '#c41e2a',
    brick: '#94503a',
    churchRoof: '#4f4642',
    bridge: '#c4c7c4',
    deck: '#8e918f',
    aviation: '#ff2a1f',
    lamp: '#ffc77a',
};

type Model = { name: string; anchor: string; object: THREE.Object3D };

/** A floor of Läppstiftet as stripes from the ground up: white facade, then a row of windows. */
function stripes(colours: string[]): THREE.DataTexture {
    const data = new Uint8Array(colours.length * 4);

    colours.forEach((hex, i) => {
        const colour = new THREE.Color(hex);
        data.set(
            [colour.r * 255, colour.g * 255, colour.b * 255, 255],
            (colours.length - 1 - i) * 4,
        );
    });

    const texture = new THREE.DataTexture(data, 1, colours.length);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapT = THREE.RepeatWrapping;
    // ExtrudeGeometry maps a wall's height in metres to v: one floor of 3.6 m per repeat.
    texture.repeat.set(1, 1 / 3.6);
    texture.magFilter = THREE.NearestFilter;
    texture.needsUpdate = true;

    return texture;
}

function prism(
    outline: Point[],
    from: number,
    to: number,
    scale = 1,
): THREE.ExtrudeGeometry {
    const [cx, cy] = outline
        .reduce(([x, y], [px, py]) => [x + px, y + py], [0, 0])
        .map((sum) => sum / outline.length);
    const shape = new THREE.Shape(
        outline.map(
            ([x, y]) =>
                new THREE.Vector2(cx + (x - cx) * scale, cy + (y - cy) * scale),
        ),
    );

    return new THREE.ExtrudeGeometry(shape, {
        depth: to - from,
        bevelEnabled: false,
    }).translate(0, 0, from);
}

/** A gabled roof along x: walls up to `eaves`, the ridge `rise` higher. */
function gable(
    length: number,
    width: number,
    eaves: number,
    rise: number,
): THREE.BufferGeometry {
    const shape = new THREE.Shape([
        new THREE.Vector2(-width / 2, 0),
        new THREE.Vector2(width / 2, 0),
        new THREE.Vector2(0, rise),
    ]);
    // The triangle stands across x and the roof runs along it: (x, y, z) to (z, x, y).
    const turn = new THREE.Matrix4().set(
        0,
        0,
        1,
        0,
        1,
        0,
        0,
        0,
        0,
        1,
        0,
        0,
        0,
        0,
        0,
        1,
    );

    return new THREE.ExtrudeGeometry(shape, {
        depth: length,
        bevelEnabled: false,
    })
        .applyMatrix4(turn)
        .translate(-length / 2, 0, eaves);
}

const box = (
    size: [number, number, number],
    at: [number, number, number],
): THREE.BufferGeometry =>
    new THREE.BoxGeometry(...size).translate(at[0], at[1], at[2] + size[2] / 2);

/** Läppstiftet: 86 m, a white shaft with bands of windows and a red top that narrows in three steps, like a lipstick. */
function lappstiftet(windows: THREE.MeshLambertMaterial): THREE.Group {
    const group = new THREE.Group();
    const red = new THREE.MeshLambertMaterial({
        color: COLOURS.lappstiftetRed,
    });
    const roof = new THREE.MeshLambertMaterial({ color: '#5d5a58' });
    const shaft = new THREE.Mesh(prism(LAPPSTIFTET_TOWER, 0, 64), [
        roof,
        windows,
    ]);
    const top = new THREE.Mesh(
        mergeGeometries([
            prism(LAPPSTIFTET_TOWER, 64, 76, 0.96),
            prism(LAPPSTIFTET_TOWER, 76, 82, 0.82),
            prism(LAPPSTIFTET_TOWER, 82, 86, 0.6),
        ]),
        red,
    );
    top.name = 'lappstiftet-top';
    group.add(shaft, top);

    return group;
}

/** Masthuggskyrkan: a brick nave and a cross wing, and a square tower of 60 m with a steep roof. */
function masthuggskyrkan(brick: THREE.MeshLambertMaterial): THREE.Group {
    const group = new THREE.Group();
    const roof = new THREE.MeshLambertMaterial({ color: COLOURS.churchRoof });
    const nave = new THREE.Group();
    nave.name = 'masthuggskyrkan-nave';
    nave.add(
        new THREE.Mesh(
            mergeGeometries([
                box([47, 19, 16], [-1.5, -7.5, 0]),
                box([22, 41, 14], [14, -6.5, 0]),
            ]),
            brick,
        ),
        new THREE.Mesh(
            mergeGeometries([
                gable(47, 19, 16, 10).translate(-1.5, -7.5, 0),
                gable(41, 22, 14, 10)
                    .rotateZ(Math.PI / 2)
                    .translate(14, -6.5, 0),
            ]),
            roof,
        ),
    );
    group.add(
        nave,
        new THREE.Mesh(box([11, 11, 44], [14, 21, 0]), brick),
        new THREE.Mesh(
            new THREE.ConeGeometry(7.8, 16, 4, 1)
                .rotateX(Math.PI / 2)
                .rotateZ(Math.PI / 4)
                .translate(14, 21, 52),
            roof,
        ),
    );
    // The outline lies about 4° off the compass.
    group.rotation.z = (-4 * Math.PI) / 180;

    return group;
}

/** Älvsborgsbron along its own x axis, 0 at the middle of the main span: deck, two towers, two main cables. */
function alvsborgsbron(
    length: [number, number],
    lights: { aviation: THREE.Vector3[]; lamps: THREE.Vector3[] },
): THREE.Group {
    const group = new THREE.Group();
    const steel = new THREE.MeshLambertMaterial({ color: COLOURS.bridge });
    const half = BRIDGE.span / 2;
    const deckAt = (x: number) =>
        Math.abs(x) <= half
            ? BRIDGE.deck + 4 * (1 - (x / half) ** 2)
            : BRIDGE.deck -
              ((BRIDGE.deck - (x < 0 ? BRIDGE.ends.north : BRIDGE.ends.south)) *
                  (Math.abs(x) - half)) /
                  ((x < 0 ? length[0] : length[1]) - half);
    const deck: THREE.BufferGeometry[] = [];
    const piers: THREE.BufferGeometry[] = [];
    const steps = 48;

    for (let i = 0; i < steps; i++) {
        const x0 = -length[0] + ((length[0] + length[1]) * i) / steps;
        const x1 = -length[0] + ((length[0] + length[1]) * (i + 1)) / steps;
        const [z0, z1] = [deckAt(x0), deckAt(x1)];
        const run = Math.hypot(x1 - x0, z1 - z0);
        deck.push(
            new THREE.BoxGeometry(run + 0.5, BRIDGE.width, 3)
                .rotateY(-Math.atan2(z1 - z0, x1 - x0))
                .translate((x0 + x1) / 2, 0, (z0 + z1) / 2 - 1.5),
        );

        if (Math.abs(x0) > half + 20) {
            piers.push(box([4, 10, z0 - 3], [x0, 0, 0]));
        }

        for (const side of [-1, 1]) {
            lights.lamps.push(
                new THREE.Vector3(x0, (side * BRIDGE.width) / 2, z0 + 1),
            );
        }
    }

    const deckMesh = new THREE.Mesh(
        mergeGeometries(deck),
        new THREE.MeshLambertMaterial({ color: COLOURS.deck }),
    );
    deckMesh.name = 'alvsborgsbron-deck';
    group.add(deckMesh, new THREE.Mesh(mergeGeometries(piers), steel));

    const legs = BRIDGE.width / 2 + 2;
    [-half, half].forEach((x, i) => {
        const tower = new THREE.Mesh(
            mergeGeometries([
                box([5, 5, BRIDGE.tower], [x, -legs, 0]),
                box([5, 5, BRIDGE.tower], [x, legs, 0]),
                box([5, legs * 2 + 5, 4], [x, 0, BRIDGE.deck - 8]),
                box([5, legs * 2 + 5, 4], [x, 0, BRIDGE.tower - 6]),
                box([5, legs * 2 + 5, 3], [x, 0, 75]),
            ]),
            steel,
        );
        tower.name = `alvsborgsbron-tower-${i}`;
        group.add(tower);
        lights.aviation.push(
            new THREE.Vector3(x, -legs, BRIDGE.tower + 1),
            new THREE.Vector3(x, legs, BRIDGE.tower + 1),
        );
    });

    const top = BRIDGE.tower - 2;
    // A cable from one point (x, z) to another, hanging `sag` metres below the straight line at its middle.
    const cable = (
        y: number,
        [xa, za]: [number, number],
        [xb, zb]: [number, number],
        sag: number,
    ) =>
        new THREE.TubeGeometry(
            new THREE.CatmullRomCurve3(
                Array.from({ length: 17 }, (_, k) => {
                    const t = k / 16;

                    return new THREE.Vector3(
                        xa + (xb - xa) * t,
                        y,
                        za + (zb - za) * t - sag * 4 * t * (1 - t),
                    );
                }),
            ),
            32,
            1.4,
            5,
        );
    const anchorage = half + BRIDGE.side;
    const cables = [-1, 1].flatMap((side) => {
        const y = side * (BRIDGE.width / 2 + 0.5);

        return [
            cable(y, [-half, top], [half, top], top - BRIDGE.deck - 6),
            cable(y, [-anchorage, deckAt(-anchorage) + 2], [-half, top], 6),
            cable(y, [half, top], [anchorage, deckAt(anchorage) + 2], 6),
        ];
    });
    const cableMesh = new THREE.Mesh(mergeGeometries(cables), steel);
    cableMesh.name = 'alvsborgsbron-cables';
    group.add(cableMesh);

    return group;
}

/**
 * Low-poly models of Läppstiftet, Masthuggskyrkan and Älvsborgsbron in local metres (east, north, up from the sea),
 * for the Three.js layer. The extrusions they replace are HIDDEN_FEATURES. At dusk and at night the windows of
 * Läppstiftet light up, the church tower is floodlit, and the bridge shows its aviation lights and deck lamps.
 */
export function landmarkModels(geometry: CityGeometry, palette: Palette) {
    const group = new THREE.Group();
    const windows = new THREE.MeshLambertMaterial({
        map: stripes([
            COLOURS.lappstiftetWhite,
            COLOURS.lappstiftetWhite,
            '#9fb0bf',
            COLOURS.lappstiftetWhite,
        ]),
        emissiveMap: stripes(['#000000', '#000000', '#ffffff', '#000000']),
    });
    const lights = {
        aviation: [] as THREE.Vector3[],
        lamps: [] as THREE.Vector3[],
    };
    const [north, south] = BRIDGE_ENDS.map(([lon, lat]) => project(lon, lat));
    const { lon, lat } = geometry.landmarks.alvsborgsbron;
    const [ax, ay] = project(lon, lat);
    const along = new THREE.Vector2(south[0] - north[0], south[1] - north[1]);
    const total = along.length();
    along.normalize();
    // The middle of the main span: the landmark's anchor, moved onto the line of the road.
    const middle = THREE.MathUtils.clamp(
        (ax - north[0]) * along.x + (ay - north[1]) * along.y,
        BRIDGE.span,
        total - BRIDGE.span,
    );
    const bridge = alvsborgsbron([middle, total - middle], lights);
    bridge.position.set(
        north[0] + along.x * middle,
        north[1] + along.y * middle,
        0,
    );
    bridge.rotation.z = Math.atan2(along.y, along.x);

    const brick = new THREE.MeshLambertMaterial({ color: COLOURS.brick });
    const tower = lappstiftet(windows);
    lights.aviation.push(new THREE.Vector3(0, 0, 86));

    const models: Model[] = [
        { name: 'lappstiftet', anchor: 'lappstiftet', object: tower },
        {
            name: 'masthuggskyrkan',
            anchor: 'masthuggskyrkan',
            object: masthuggskyrkan(brick),
        },
    ];

    for (const model of models) {
        const anchor = geometry.landmarks[model.anchor];
        model.object.name = model.name;
        model.object.position.set(...project(anchor.lon, anchor.lat), 0);
        group.add(model.object);
    }

    bridge.name = 'alvsborgsbron';
    group.add(bridge);

    const points = (
        list: THREE.Vector3[],
        parent: THREE.Object3D,
        colour: string,
        size: number,
    ) => {
        const material = new THREE.PointsMaterial({
            color: colour,
            size,
            sizeAttenuation: false,
            transparent: true,
            depthWrite: false,
        });
        parent.add(
            new THREE.Points(
                new THREE.BufferGeometry().setFromPoints(list),
                material,
            ),
        );

        return material;
    };
    const aviation = [
        points(lights.aviation.slice(0, 4), bridge, COLOURS.aviation, 3),
        points(lights.aviation.slice(4), tower, COLOURS.aviation, 3),
    ];
    const lamps = points(lights.lamps, bridge, COLOURS.lamp, 2);
    windows.emissive.set(palette.windows.lit);
    brick.emissive.set(COLOURS.lamp);

    const paint = (next: Palette, progress: number, from: Palette) => {
        const mix = (a: number, b: number) => a + (b - a) * progress;
        const lamp = mix(from.lamps, next.lamps);
        windows.emissiveIntensity = mix(from.windows.share, next.windows.share);
        brick.emissiveIntensity = lamp * 0.22;
        aviation.forEach((material) => (material.opacity = lamp));
        lamps.opacity = lamp;
    };

    paint(palette, 1, palette);

    return {
        group,
        /** Sets each landmark on the ground under it. The bridge stands on the water. */
        update(groundAt: (lon: number, lat: number) => number): void {
            for (const model of models) {
                const anchor = geometry.landmarks[model.anchor];
                model.object.position.z = groundAt(anchor.lon, anchor.lat);
            }
        },
        paint,
    };
}
