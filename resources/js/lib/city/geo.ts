/** Metres east and north of the origin, along the Web Mercator plane that MapLibre draws on. */
export type Point = [number, number];

/** A camera: where it is, how high above the sea, where it looks (0° north, clockwise) and its tilt (0° straight down). */
export type Pose = {
    lon: number;
    lat: number;
    altitude: number;
    bearing: number;
    pitch: number;
};

/** resources/maps/goteborg-geometry.json, written by map:routes. */
export type CityGeometry = {
    routes: Record<
        string,
        {
            kind: 'tram' | 'ferry' | 'straight';
            coordinates: [number, number][];
        }
    >;
    landmarks: Record<
        string,
        { name: string; lon: number; lat: number; source: string }
    >;
};

/** Stenpiren, the middle of what the camera shows. */
export const ORIGIN = { lon: 11.955, lat: 57.705 };

const EARTH = 40075016.686;
const METRES = EARTH * Math.cos((ORIGIN.lat * Math.PI) / 180);
const mercatorX = (lon: number) => (lon + 180) / 360;
const mercatorY = (lat: number) =>
    (1 - Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) / Math.PI) / 2;
const X0 = mercatorX(ORIGIN.lon);
const Y0 = mercatorY(ORIGIN.lat);

export function project(lon: number, lat: number): Point {
    return [(mercatorX(lon) - X0) * METRES, (Y0 - mercatorY(lat)) * METRES];
}

export function unproject(x: number, y: number): [number, number] {
    return [
        (x / METRES + X0) * 360 - 180,
        (Math.atan(Math.sinh(Math.PI * (1 - 2 * (Y0 - y / METRES)))) * 180) /
            Math.PI,
    ];
}
