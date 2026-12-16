import type {
    ExpressionSpecification,
    FillExtrusionLayerSpecification,
    FilterSpecification,
    LightSpecification,
    SkySpecification,
    StyleSpecification,
} from 'maplibre-gl';
import towersUrl from '../../../maps/masthugget-towers.json?url';
import { BRIDGE_WATER, HIDDEN_FEATURES } from './landmarks';
import type { LightPhase } from './sun';

/** What a facade is made of: warm stone, brick, plaster, or glass on tall and office buildings. */
export const MATERIALS = ['stone', 'brick', 'plaster', 'glass'] as const;
export type Material = (typeof MATERIALS)[number];

/**
 * The colours of the city in each light. Scene constants, not UI tokens (stage 5 decision), starting from the dusk of
 * the spike: violet-to-pink sky, warm low sun, lit windows and lamps.
 */
export type Palette = {
    sky: SkySpecification;
    light: LightSpecification;
    sea: string;
    land: string;
    green: string;
    forest: string;
    /** Bare granite, which Göteborg has much of. */
    rock: string;
    road: string;
    rail: string;
    walls: Record<Material, string>;
    /** Tile, sheet metal, copper and dark felt. */
    roofs: [string, string, string, string];
    shade: string;
    /** The light on the water: the sky by day, the low sun at dusk, lamps at night. */
    sheen: string;
    /** Opacity of the warm glow along streets. */
    lamps: number;
    /** Opacity of the wide glow under the route lines. */
    glow: number;
    windows: { dark: string; lit: string; share: number };
    vehicles: { ambient: string; sun: string; windows: string };
};

export const PALETTES: Record<LightPhase, Palette> = {
    day: {
        sky: {
            'sky-color': '#6aaee6',
            'horizon-color': '#dceaf5',
            'fog-color': '#dfe8ef',
            'sky-horizon-blend': 0.6,
            'horizon-fog-blend': 0.5,
            'fog-ground-blend': 0.7,
            'atmosphere-blend': 0,
        },
        light: {
            anchor: 'map',
            position: [1.2, 200, 40],
            color: '#fff4e0',
            intensity: 0.3,
        },
        sea: '#a9c9df',
        land: '#e6e1d6',
        green: '#a9cc8c',
        forest: '#7fa56a',
        rock: '#b9b2a6',
        road: '#fbfaf6',
        rail: '#a7a197',
        walls: {
            stone: '#e2d2b4',
            brick: '#b86a50',
            plaster: '#efe4cc',
            glass: '#a7bccb',
        },
        roofs: ['#94604f', '#7c8389', '#77a08e', '#55585d'],
        shade: '#6f7a86',
        sheen: '#e6f0f7',
        lamps: 0,
        glow: 0.35,
        windows: { dark: '#7d8fa3', lit: '#7d8fa3', share: 0 },
        vehicles: { ambient: '#d9e4ef', sun: '#fff4e0', windows: '#253348' },
    },
    dusk: {
        sky: {
            'sky-color': '#2b2456',
            'horizon-color': '#ef8aa0',
            'fog-color': '#6e4a7c',
            'sky-horizon-blend': 0.7,
            'horizon-fog-blend': 0.6,
            'fog-ground-blend': 0.75,
            'atmosphere-blend': 0,
        },
        light: {
            anchor: 'map',
            position: [1.2, 255, 78],
            color: '#ffd2b8',
            intensity: 0.3,
        },
        sea: '#33356a',
        land: '#3d3956',
        green: '#3c5248',
        forest: '#2c4038',
        rock: '#5e5470',
        road: '#6b5f86',
        rail: '#574f70',
        walls: {
            stone: '#8e808c',
            brick: '#7a4c5a',
            plaster: '#958a98',
            glass: '#717697',
        },
        roofs: ['#684859', '#5c5976', '#596878', '#484460'],
        shade: '#160f2c',
        sheen: '#f3a07c',
        lamps: 0.55,
        glow: 0.8,
        windows: { dark: '#463d63', lit: '#ffcf85', share: 0.5 },
        vehicles: { ambient: '#6a5a8a', sun: '#ffb07a', windows: '#ffd08a' },
    },
    night: {
        sky: {
            'sky-color': '#081130',
            'horizon-color': '#1d2c58',
            'fog-color': '#0f1b3d',
            'sky-horizon-blend': 0.6,
            'horizon-fog-blend': 0.6,
            'fog-ground-blend': 0.8,
            'atmosphere-blend': 0,
        },
        light: {
            anchor: 'map',
            position: [1.2, 160, 50],
            color: '#e4e9ff',
            intensity: 0.25,
        },
        sea: '#0a1230',
        land: '#151b31',
        green: '#16262a',
        forest: '#102024',
        rock: '#272b3d',
        road: '#2b3150',
        rail: '#262b44',
        walls: {
            stone: '#494955',
            brick: '#3d2c39',
            plaster: '#4c4e5c',
            glass: '#38435b',
        },
        roofs: ['#332939', '#2c3349', '#2b3b4a', '#21273d'],
        shade: '#03060f',
        sheen: '#ffc56e',
        lamps: 0.85,
        glow: 1,
        windows: { dark: '#1c2236', lit: '#ffc56e', share: 0.7 },
        vehicles: { ambient: '#3a4670', sun: '#a8b8ff', windows: '#ffcf7a' },
    },
};

/** The facades, three of each material that differ in which windows are lit, and the sheen on the water. */
export const STYLE_IMAGES = [
    ...MATERIALS.flatMap((material) =>
        [0, 1, 2].map((seed) => `walls-${material}-${seed}`),
    ),
    'water-sheen',
];

const HEIGHT: ExpressionSpecification = ['coalesce', ['get', 'height'], 9];
/** A stable number per feature, from its OpenStreetMap id, to vary buildings that are alike. */
const VARY = (n: number): ExpressionSpecification => [
    '%',
    ['to-number', ['id'], 0],
    n,
];

const MATERIAL: ExpressionSpecification = [
    'case',
    [
        'any',
        ['>=', HEIGHT, 45],
        [
            'all',
            ['>=', HEIGHT, 20],
            [
                'in',
                ['get', 'kind_detail'],
                ['literal', ['office', 'commercial', 'hotel', 'retail']],
            ],
        ],
    ],
    'glass',
    [
        'in',
        ['get', 'kind_detail'],
        [
            'literal',
            [
                'church',
                'cathedral',
                'chapel',
                'civic',
                'government',
                'public',
                'museum',
                'university',
                'train_station',
            ],
        ],
    ],
    'stone',
    [
        'in',
        ['get', 'kind_detail'],
        ['literal', ['industrial', 'warehouse', 'parking', 'garage', 'roof']],
    ],
    'plaster',
    [
        'match',
        VARY(10),
        [0, 1, 2, 3, 4],
        'brick',
        [5, 6, 7],
        'plaster',
        'stone',
    ],
];

const NOT_HIDDEN: ExpressionSpecification = [
    '!',
    ['in', ['to-number', ['id'], 0], ['literal', HIDDEN_FEATURES]],
];

const GREEN: ExpressionSpecification = [
    'in',
    ['get', 'kind'],
    [
        'literal',
        [
            'park',
            'grass',
            'garden',
            'golf_course',
            'meadow',
            'cemetery',
            'playground',
            'village_green',
            'recreation_ground',
            'allotments',
            'dog_park',
            'pitch',
        ],
    ],
];

const FOREST: ExpressionSpecification = [
    'in',
    ['get', 'kind'],
    ['literal', ['forest', 'wood', 'scrub', 'nature_reserve']],
];

const STREETS: ExpressionSpecification = [
    'all',
    [
        'in',
        ['get', 'kind'],
        ['literal', ['highway', 'major_road', 'medium_road', 'minor_road']],
    ],
    ['!=', ['get', 'is_tunnel'], true],
];

/** Every source and layer of the city. `tiles` is the address the tile files are served under, like /maps. */
export function cityStyle(
    tiles: string,
    phase: LightPhase,
    routes: GeoJSON.FeatureCollection,
): StyleSpecification {
    const palette = PALETTES[phase];
    const terrain = `pmtiles://${tiles}/terrain.pmtiles`;

    return {
        version: 8,
        // Every change of light eases over 10 s.
        transition: { duration: 10_000, delay: 0 },
        sky: palette.sky,
        light: palette.light,
        sources: {
            city: {
                type: 'vector',
                url: `pmtiles://${tiles}/goteborg.pmtiles`,
            },
            terrain: {
                type: 'raster-dem',
                url: terrain,
                tileSize: 512,
                encoding: 'terrarium',
            },
            // Its own source, as MapLibre advises for a hillshade over terrain from the same tiles.
            relief: {
                type: 'raster-dem',
                url: terrain,
                tileSize: 512,
                encoding: 'terrarium',
            },
            routes: { type: 'geojson', data: routes },
            'bridge-water': { type: 'geojson', data: BRIDGE_WATER },
            // Two towers the low-zoom tiles merge into Masthuggskyrkan, drawn on their own where that is hidden.
            towers: { type: 'geojson', data: towersUrl },
        },
        terrain: { source: 'terrain', exaggeration: 1 },
        layers: [
            {
                id: 'sea',
                type: 'background',
                paint: { 'background-color': palette.sea },
            },
            {
                id: 'land',
                type: 'fill',
                source: 'city',
                'source-layer': 'earth',
                paint: { 'fill-color': palette.land },
            },
            {
                id: 'green',
                type: 'fill',
                source: 'city',
                'source-layer': 'landuse',
                filter: GREEN,
                paint: { 'fill-color': palette.green },
            },
            {
                id: 'forest',
                type: 'fill',
                source: 'city',
                'source-layer': 'landuse',
                filter: FOREST,
                paint: { 'fill-color': palette.forest },
            },
            {
                id: 'rock',
                type: 'fill',
                source: 'city',
                'source-layer': 'landuse',
                filter: ['==', ['get', 'kind'], 'bare_rock'],
                paint: { 'fill-color': palette.rock },
            },
            {
                id: 'water',
                type: 'fill',
                source: 'city',
                'source-layer': 'water',
                paint: { 'fill-pattern': 'water-sheen' },
            },
            // The hills of the city from the terrain tiles, lit from the northwest.
            {
                id: 'relief',
                type: 'hillshade',
                source: 'relief',
                paint: {
                    'hillshade-shadow-color': palette.shade,
                    'hillshade-highlight-color': 'rgba(255, 255, 255, 0.2)',
                    'hillshade-accent-color': palette.shade,
                    'hillshade-exaggeration': 0.5,
                },
            },
            {
                id: 'streets',
                type: 'line',
                source: 'city',
                'source-layer': 'roads',
                filter: STREETS,
                paint: {
                    'line-color': palette.road,
                    'line-width': [
                        'match',
                        ['get', 'kind'],
                        ['highway', 'major_road'],
                        3,
                        1.5,
                    ],
                },
            },
            {
                id: 'rail',
                type: 'line',
                source: 'city',
                'source-layer': 'roads',
                filter: [
                    'all',
                    ['==', ['get', 'kind'], 'rail'],
                    ['!=', ['get', 'is_tunnel'], true],
                ],
                paint: { 'line-color': palette.rail, 'line-width': 1 },
            },
            {
                id: 'lamps',
                type: 'line',
                source: 'city',
                'source-layer': 'roads',
                filter: STREETS,
                paint: {
                    'line-color': '#ffb25e',
                    'line-width': [
                        'match',
                        ['get', 'kind'],
                        ['highway', 'major_road'],
                        7,
                        4,
                    ],
                    'line-blur': 4,
                    'line-opacity': palette.lamps,
                },
            },
            // The same water again, over the flat roads that Älvsborgsbron's deck replaces.
            {
                id: 'bridge-water',
                type: 'fill',
                source: 'bridge-water',
                paint: { 'fill-pattern': 'water-sheen' },
            },
            {
                id: 'route-glow',
                type: 'line',
                source: 'routes',
                layout: { 'line-cap': 'round', 'line-join': 'round' },
                paint: {
                    'line-color': ['get', 'color'],
                    'line-width': 12,
                    'line-blur': 9,
                    'line-offset': ['get', 'offset'],
                    'line-opacity': palette.glow * 0.7,
                },
            },
            {
                id: 'routes',
                type: 'line',
                source: 'routes',
                layout: { 'line-cap': 'round', 'line-join': 'round' },
                paint: {
                    'line-color': ['get', 'color'],
                    'line-width': 2.5,
                    'line-offset': ['get', 'offset'],
                },
            },
            {
                id: 'buildings',
                type: 'fill-extrusion',
                source: 'city',
                'source-layer': 'buildings',
                filter: NOT_HIDDEN,
                paint: WALLS,
            },
            // The window images would fall on the roofs too, so a plain lid covers them.
            {
                id: 'roofs',
                type: 'fill-extrusion',
                source: 'city',
                'source-layer': 'buildings',
                filter: NOT_HIDDEN,
                paint: roofs(palette),
            },
            {
                id: 'tower-walls',
                type: 'fill-extrusion',
                source: 'towers',
                filter: TOWER_ZOOMS,
                paint: WALLS,
            },
            {
                id: 'tower-roofs',
                type: 'fill-extrusion',
                source: 'towers',
                filter: TOWER_ZOOMS,
                paint: roofs(palette),
            },
        ],
    };
}

/** The facades of every building: a window image of its material, darker towards the street, as daylight is. */
const WALLS: FillExtrusionLayerSpecification['paint'] = {
    'fill-extrusion-pattern': [
        'concat',
        'walls-',
        MATERIAL,
        '-',
        ['to-string', ['%', ['round', HEIGHT], 3]],
    ],
    'fill-extrusion-height': HEIGHT,
    'fill-extrusion-base': ['coalesce', ['get', 'min_height'], 0],
    'fill-extrusion-vertical-gradient': true,
};

function roofs(palette: Palette): FillExtrusionLayerSpecification['paint'] {
    return {
        'fill-extrusion-color': roofColour(palette),
        'fill-extrusion-height': ['+', HEIGHT, 0.4],
        'fill-extrusion-base': HEIGHT,
        'fill-extrusion-vertical-gradient': false,
    };
}

/** A redrawn tower only at the tile zooms its own feature is missing from the tiles (tile zoom, as filters see it). */
const TOWER_ZOOMS: FilterSpecification = [
    'all',
    ['>=', ['zoom'], ['get', 'minzoom']],
    ['<', ['zoom'], ['get', 'maxzoom']],
];

/** Brick under tile, plaster under sheet metal, stone under tile or copper, glass under a dark flat roof. */
function roofColour(palette: Palette): ExpressionSpecification {
    const [tile, metal, copper, dark] = palette.roofs;

    return [
        'match',
        MATERIAL,
        'brick',
        ['case', ['==', VARY(2), 0], metal, tile],
        'plaster',
        ['case', ['==', VARY(4), 0], tile, metal],
        'stone',
        ['case', ['==', VARY(3), 0], copper, tile],
        dark,
    ];
}

const rgb = (hex: string) =>
    [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

/** A seeded random number from 0 to 1, the same on every visit. */
function seeded(seed: number): () => number {
    let random = seed * 9301 + 49297;

    return () => {
        random = (random * 9301 + 49297) % 233280;

        return random / 233280;
    };
}

/** A facade: rows of windows in a wall of one material, a seeded share of them lit. Glass is mostly window. */
function facadeImage(
    palette: Palette,
    material: Material,
    seed: number,
): ImageData {
    const size = 16;
    const image = new ImageData(size, size);
    const [wall, dark, lit] = [
        palette.walls[material],
        material === 'glass' ? palette.sea : palette.windows.dark,
        palette.windows.lit,
    ].map(rgb);
    const random = seeded(seed + MATERIALS.indexOf(material) * 3);
    // The glass in each 4 px cell: 3 px square on a glass facade, 2 px in a wall.
    const [from, to] = material === 'glass' ? [0, 2] : [1, 2];

    for (let row = 0; row < size; row += 4) {
        for (let column = 0; column < size; column += 4) {
            const window = random() < palette.windows.share ? lit : dark;

            for (let y = 0; y < 4; y++) {
                for (let x = 0; x < 4; x++) {
                    const isGlass =
                        x >= from && x <= to && y >= from && y <= to;
                    image.data.set(
                        [...(isGlass ? window : wall), 255],
                        ((row + y) * size + column + x) * 4,
                    );
                }
            }
        }
    }

    return image;
}

/** The water: its colour with short streaks of light lying across it. */
function sheenImage(palette: Palette): ImageData {
    const size = 64;
    const image = new ImageData(size, size);
    const [sea, sheen] = [palette.sea, palette.sheen].map(rgb);
    const random = seeded(7);

    for (let i = 0; i < size * size; i++) {
        image.data.set([...sea, 255], i * 4);
    }

    for (let streak = 0; streak < 18; streak++) {
        const [x, y, length, strength] = [
            Math.floor(random() * size),
            Math.floor(random() * size),
            3 + Math.floor(random() * 9),
            0.1 + random() * 0.25,
        ];

        for (let k = 0; k < length; k++) {
            const at = (y * size + ((x + k) % size)) * 4;
            const fade = strength * Math.sin((Math.PI * (k + 0.5)) / length);
            image.data.set(
                sea.map((value, c) => value + (sheen[c] - value) * fade),
                at,
            );
        }
    }

    return image;
}

/** One of STYLE_IMAGES in a light. */
export function styleImage(palette: Palette, id: string): ImageData {
    if (id === 'water-sheen') {
        return sheenImage(palette);
    }

    const [, material, seed] = id.split('-');

    return facadeImage(palette, material as Material, Number(seed));
}

/** Changes every colour of the map to another light. The style's transition eases it over 10 s. */
export function paintPhase(
    map: import('maplibre-gl').Map,
    phase: LightPhase,
): void {
    const palette = PALETTES[phase];

    map.setSky(palette.sky);
    map.setLight(palette.light);
    map.setPaintProperty('sea', 'background-color', palette.sea);
    map.setPaintProperty('land', 'fill-color', palette.land);
    map.setPaintProperty('green', 'fill-color', palette.green);
    map.setPaintProperty('forest', 'fill-color', palette.forest);
    map.setPaintProperty('rock', 'fill-color', palette.rock);
    map.setPaintProperty('relief', 'hillshade-shadow-color', palette.shade);
    map.setPaintProperty('relief', 'hillshade-accent-color', palette.shade);
    map.setPaintProperty('streets', 'line-color', palette.road);
    map.setPaintProperty('rail', 'line-color', palette.rail);
    map.setPaintProperty('lamps', 'line-opacity', palette.lamps);
    map.setPaintProperty('route-glow', 'line-opacity', palette.glow * 0.7);
    for (const layer of ['roofs', 'tower-roofs']) {
        map.setPaintProperty(
            layer,
            'fill-extrusion-color',
            roofColour(palette),
        );
    }
    STYLE_IMAGES.forEach((id) => map.updateImage(id, styleImage(palette, id)));
}
