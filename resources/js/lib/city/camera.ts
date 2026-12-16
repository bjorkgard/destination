import type { CityGeometry, Point, Pose } from './geo';
import { project, unproject } from './geo';

export const LAP_SECONDS = 120;

/** A little wider than MapLibre's 36.87°, so the river, the landmarks and a band of sky share the frame. */
export const VERTICAL_FOV = 45;

type Keyframe = {
    /** The point the camera is above. */
    eye: Point;
    bearing: number;
    pitch: number;
    altitude: number;
};

export type CameraLoop = {
    frames: Keyframe[];
    landmarks: CityGeometry['landmarks'];
};

const towards = (from: Point, to: Point, metres: number): Point => {
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]);

    return [
        from[0] + ((to[0] - from[0]) * metres) / length,
        from[1] + ((to[1] - from[1]) * metres) / length,
    ];
};

/** The bearing from one point to another, 0° north, clockwise. */
const bearingOf = (from: Point, to: Point): number =>
    ((Math.atan2(to[0] - from[0], to[1] - from[1]) * 180) / Math.PI + 360) %
    360;

/**
 * Four views of the landmarks, each tilted up enough to show the horizon and sky: down Göta älv from above Lilla Bommen
 * towards Älvsborgsbron, past Feskekôrka and the canal, at Masthuggskyrkan on its hill with the bridge beyond, and
 * back east over the centre, still looking down the river.
 */
export function keyframes(geometry: CityGeometry): CameraLoop {
    const { landmarks } = geometry;
    const at = (id: string) => project(landmarks[id].lon, landmarks[id].lat);
    const [lappstiftet, feskekorka, masthugget, bridge] = [
        at('lappstiftet'),
        at('feskekorka'),
        at('masthuggskyrkan'),
        at('alvsborgsbron'),
    ];
    const downRiver = bearingOf(lappstiftet, bridge);
    // Läppstiftet far enough ahead to stand in the top half of a phone.
    const start = towards(lappstiftet, bridge, -2000);
    const canal = towards(feskekorka, masthugget, -1000);
    const hill = towards(masthugget, bridge, -1000);
    const centre = towards(
        [
            (feskekorka[0] + masthugget[0]) / 2,
            (feskekorka[1] + masthugget[1]) / 2,
        ],
        bridge,
        -3200,
    );

    return {
        landmarks,
        frames: [
            { eye: start, bearing: downRiver, pitch: 72, altitude: 600 },
            {
                eye: canal,
                bearing: bearingOf(canal, masthugget),
                pitch: 72,
                altitude: 520,
            },
            {
                eye: hill,
                bearing: bearingOf(hill, bridge),
                pitch: 73,
                altitude: 500,
            },
            {
                eye: centre,
                bearing: bearingOf(centre, masthugget),
                pitch: 72,
                altitude: 640,
            },
        ],
    };
}

/** Closed Catmull-Rom: passes every keyframe at a steady pace, with no stop and no corner. */
function spline(
    p0: number,
    p1: number,
    p2: number,
    p3: number,
    t: number,
): number {
    return (
        0.5 *
        (2 * p1 +
            (p2 - p0) * t +
            (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t +
            (3 * p1 - p0 - 3 * p2 + p3) * t * t * t)
    );
}

/** Where the camera is a number of seconds into the loop. */
export function cameraAt(loop: CameraLoop, seconds: number): Pose {
    const { frames } = loop;
    const n = frames.length;
    const position = ((((seconds / LAP_SECONDS) % 1) + 1) % 1) * n;
    const i = Math.floor(position);
    const t = position - i;
    const [a, b, c, d] = [-1, 0, 1, 2].map((k) => frames[(i + k + n) % n]);
    const value = (pick: (frame: Keyframe) => number) =>
        spline(pick(a), pick(b), pick(c), pick(d), t);
    // Each bearing is taken the short way round from the frame before it, so that 359° next to 1° does not spin.
    const unwrap = (from: number, to: number) =>
        from + ((((to - from) % 360) + 540) % 360) - 180;
    const bearings = [a.bearing];

    for (const frame of [b, c, d]) {
        bearings.push(unwrap(bearings[bearings.length - 1], frame.bearing));
    }

    const bearing = spline(
        bearings[0],
        bearings[1],
        bearings[2],
        bearings[3],
        t,
    );
    const pitch = value((frame) => frame.pitch);
    const altitude = value((frame) => frame.altitude);
    const [lon, lat] = unproject(
        value((frame) => frame.eye[0]),
        value((frame) => frame.eye[1]),
    );

    return {
        lon,
        lat,
        altitude,
        bearing: ((bearing % 360) + 360) % 360,
        pitch,
    };
}
