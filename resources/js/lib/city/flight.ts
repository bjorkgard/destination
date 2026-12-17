import { VERTICAL_FOV } from './camera';
import type { CityGeometry, Point, Pose } from './geo';
import { project, unproject } from './geo';
import type { RouteType } from '@/types/game';

/** One route of a flight. Null type for a grey route. */
export type FlightRoute = {
    id: string;
    from: string;
    to: string;
    type: RouteType | null;
};

/** A seat's longest route as PlanFlight sends it: the engine's routes in travel order, and its length in cars. */
export type Flight = {
    mapVersion: number;
    length: number;
    routes: FlightRoute[];
};

/** The geometry file, which carries the version of the map it was drawn for. */
export type FlightGeometry = CityGeometry & { version: number };

export type FlightSegment = {
    id: string;
    type: RouteType | null;
    /** What runs on it. A bike route only glows. */
    vehicle: 'tram' | 'ferry' | null;
    /** In travel order. */
    points: Point[];
};

/** The whole route as one line, with the distance from the start to each point. */
export type FlightPath = {
    segments: FlightSegment[];
    points: Point[];
    distances: number[];
    length: number;
};

/** A building's bounding box in metres, its top above the ground under it. */
export type Box = {
    minX: number;
    minY: number;
    maxX: number;
    maxY: number;
    top: number;
};

/** Seconds of the rise from the overview at the start, and of the pull back to it at the end. */
export const RISE = 2;
export const PULL_BACK = 3;

/** Metres: the camera looks at the route this far ahead, from this far behind that point, this far to the side and up. */
const AHEAD = 200;
const BEHIND = 120;
const SIDE = 40;
export const HEIGHT = 150;
export const MAX_HEIGHT = 450;

const MIN_PITCH = 55;

/** Lower than the spec's 55°, only when nothing else keeps the route in the frame. */
const LOWEST_PITCH = 35;

/** The lead stays this far inside the frame's edges (-1 to 1), a 10 % margin. */
const LEAD_MARGIN = 0.8;

/** Metres the camera may draw back behind the lead when tilting down is not enough. */
const MAX_BACK = 2000;

/** Half the city's 45° vertical field of view, as a tangent. */
const HALF_FOV = Math.tan((VERTICAL_FOV / 2) * (Math.PI / 180));

/** Degrees a second. */
const MAX_TURN = 20;

/** Seconds to rise over a building, and to stay up after the view is clear. */
const LIFT_TIME = 1;
const STAY_UP = 2;

/** The step in which the camera tries heights over a building. */
const LIFT_STEP = 25;

export function flightSeconds(cars: number): number {
    return Math.min(Math.max(8 + 1.5 * cars, 12), 45);
}

/**
 * The route as one line from its first station to its last. The routes keep the order given, the engine's; each is
 * turned to run on from where the one before it ended. Null when the geometry is for another map or lacks a route.
 */
export function flightPath(
    flight: Flight,
    geometry: FlightGeometry,
): FlightPath | null {
    if (
        geometry.version !== flight.mapVersion ||
        flight.routes.length === 0 ||
        flight.routes.some(({ id }) => !(id in geometry.routes))
    ) {
        return null;
    }

    let at = startOf(flight.routes);
    const segments = flight.routes.map((route): FlightSegment => {
        const line = geometry.routes[route.id];
        const points = line.coordinates.map(([lon, lat]) => project(lon, lat));
        const isReversed = at !== route.from;
        at = isReversed ? route.from : route.to;

        return {
            id: route.id,
            type: route.type,
            vehicle:
                route.type === 'bike'
                    ? null
                    : route.type === 'ferry' || line.kind === 'ferry'
                      ? 'ferry'
                      : 'tram',
            points: isReversed ? points.reverse() : points,
        };
    });
    const points = segments.flatMap((segment, i) =>
        i === 0 ? segment.points : segment.points.slice(1),
    );
    const distances = [0];

    points.slice(1).forEach((point, i) => {
        distances.push(distances[i] + distance(points[i], point));
    });

    return { segments, points, distances, length: distances.at(-1)! };
}

/** The end of the first route that the others continue from. Two routes between the same stations allow either. */
function startOf(routes: FlightRoute[]): string {
    const first = routes[0];

    for (const start of [first.from, first.to]) {
        let at = start;
        const isChain = routes.every((route) => {
            if (at !== route.from && at !== route.to) {
                return false;
            }

            at = at === route.from ? route.to : route.from;

            return true;
        });

        if (isChain) {
            return start;
        }
    }

    return first.from;
}

/** How far along the route the flight is: still at the start while rising, at the end while pulling back. */
export function distanceAt(
    path: FlightPath,
    cars: number,
    seconds: number,
): number {
    const travel = flightSeconds(cars) - RISE - PULL_BACK;

    return Math.min(Math.max((seconds - RISE) / travel, 0), 1) * path.length;
}

/** The point at a distance along the route, held at its ends. */
export function pointAlong(path: FlightPath, at: number): Point {
    const d = Math.min(Math.max(at, 0), path.length);
    let lo = 0;
    let hi = path.distances.length - 1;

    while (hi - lo > 1) {
        const mid = (lo + hi) >> 1;

        if (path.distances[mid] <= d) {
            lo = mid;
        } else {
            hi = mid;
        }
    }

    const [a, b] = [path.points[lo], path.points[hi]];
    const f =
        (d - path.distances[lo]) /
        (path.distances[hi] - path.distances[lo] || 1);

    return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
}

const distance = (a: Point, b: Point) => Math.hypot(b[0] - a[0], b[1] - a[1]);

/** The bearing from one point to another, 0° north, clockwise. */
const bearingOf = (from: Point, to: Point): number =>
    ((Math.atan2(to[0] - from[0], to[1] - from[1]) * 180) / Math.PI + 360) %
    360;

/** The signed difference between two bearings the short way round, -180 to 180. */
const turnOf = (from: number, to: number) =>
    ((((to - from) % 360) + 540) % 360) - 180;

const ease = (t: number) => t * t * (3 - 2 * t);

/**
 * Whether the line from one point to another passes through a box, which stands from the ground (0) to its top. The
 * slab test: the part of the line inside each pair of faces must overlap.
 */
export function segmentHitsBox(
    from: [number, number, number],
    to: [number, number, number],
    box: Box,
): boolean {
    const low = [box.minX, box.minY, 0];
    const high = [box.maxX, box.maxY, box.top];
    let enter = 0;
    let leave = 1;

    for (let axis = 0; axis < 3; axis++) {
        const step = to[axis] - from[axis];

        if (Math.abs(step) < 1e-9) {
            if (from[axis] < low[axis] || from[axis] > high[axis]) {
                return false;
            }

            continue;
        }

        const a = (low[axis] - from[axis]) / step;
        const b = (high[axis] - from[axis]) / step;
        enter = Math.max(enter, Math.min(a, b));
        leave = Math.min(leave, Math.max(a, b));

        if (enter > leave) {
            return false;
        }
    }

    return true;
}

/**
 * The lowest height over the ground, from 150 m, at which the camera sees the target past every box, else 450 m. A box
 * that the target stands in cannot be seen past from anywhere, so it is left out.
 */
export function clearHeight(eye: Point, target: Point, boxes: Box[]): number {
    const inWay = boxes.filter(
        (box) =>
            !(
                target[0] >= box.minX &&
                target[0] <= box.maxX &&
                target[1] >= box.minY &&
                target[1] <= box.maxY
            ),
    );

    for (let height = HEIGHT; height < MAX_HEIGHT; height += LIFT_STEP) {
        if (
            !inWay.some((box) =>
                segmentHitsBox([eye[0], eye[1], height], [...target, 0], box),
            )
        ) {
            return height;
        }
    }

    return MAX_HEIGHT;
}

/** Eases from one camera to another: the eye in a straight line, the bearing the short way round. */
function mixPose(a: Pose, b: Pose, t: number): Pose {
    const [ax, ay] = project(a.lon, a.lat);
    const [bx, by] = project(b.lon, b.lat);
    const [lon, lat] = unproject(ax + (bx - ax) * t, ay + (by - ay) * t);

    return {
        lon,
        lat,
        altitude: a.altitude + (b.altitude - a.altitude) * t,
        bearing: (a.bearing + turnOf(a.bearing, b.bearing) * t + 360) % 360,
        pitch: a.pitch + (b.pitch - a.pitch) * t,
    };
}

/**
 * Where a point on the ground lands in the frame of a camera, as MapLibre draws it with the city's vertical field of
 * view: -1 to 1 across and up. Null behind the camera.
 */
export function inFrame(
    pose: Pose,
    point: Point,
    ground: number,
    aspect: number,
): Point | null {
    const eye = project(pose.lon, pose.lat);
    const b = (pose.bearing * Math.PI) / 180;
    const p = (pose.pitch * Math.PI) / 180;
    const forward = [
        Math.sin(b) * Math.sin(p),
        Math.cos(b) * Math.sin(p),
        -Math.cos(p),
    ];
    // Right is level; up is right × forward.
    const right = [Math.cos(b), -Math.sin(b), 0];
    const up = [
        right[1] * forward[2],
        -right[0] * forward[2],
        right[0] * forward[1] - right[1] * forward[0],
    ];
    const v = [point[0] - eye[0], point[1] - eye[1], ground - pose.altitude];
    const dot = (a: number[]) => a[0] * v[0] + a[1] * v[1] + a[2] * v[2];
    const depth = dot(forward);

    return depth <= 0
        ? null
        : [
              dot(right) / (depth * HALF_FOV * aspect),
              dot(up) / (depth * HALF_FOV),
          ];
}

const fits = (at: Point | null, margin: number) =>
    at !== null && Math.abs(at[0]) <= margin && Math.abs(at[1]) <= margin;

/** Pitches to try, those of the spec first, then lower ones down to 35°. */
const PITCHES = [
    60,
    61,
    59,
    62,
    58,
    63,
    57,
    64,
    56,
    65,
    55,
    ...Array.from(
        { length: MIN_PITCH - LOWEST_PITCH },
        (_, i) => MIN_PITCH - 1 - i,
    ),
];

/**
 * A camera at an eye that sees the lead with a margin and the next stretch of route, or null. The bearing points
 * between the lead and the end of the stretch; the pitch is the first of PITCHES that frames both.
 */
function framed(
    eye: Point,
    altitude: number,
    lead: Point,
    stretch: Point[],
    groundAt: (point: Point) => number,
    aspect: number,
    turn: { from: number; limit: number } | null = null,
): Pose | null {
    const toLead = bearingOf(eye, lead);
    const wanted =
        (toLead + turnOf(toLead, bearingOf(eye, stretch.at(-1)!)) / 2 + 360) %
        360;
    // Within the turn limit when that frames them, else turning only as far as it takes: twice the limit, four times...
    const bearings: number[] = [];

    if (turn !== null) {
        const needed = turnOf(turn.from, wanted);

        for (
            let limit = turn.limit;
            limit > 0 && limit < Math.abs(needed);
            limit *= 2
        ) {
            bearings.push((turn.from + Math.sign(needed) * limit + 360) % 360);
        }
    }

    bearings.push(wanted);
    const [lon, lat] = unproject(...eye);

    for (const bearing of bearings) {
        for (const pitch of PITCHES) {
            const pose = { lon, lat, altitude, bearing, pitch };

            if (
                fits(
                    inFrame(pose, lead, groundAt(lead), aspect),
                    LEAD_MARGIN,
                ) &&
                stretch.every((point) =>
                    fits(inFrame(pose, point, groundAt(point), aspect), 1),
                )
            ) {
                return pose;
            }
        }
    }

    return null;
}

/** A view of the whole route from high up, looking along a bearing at the middle of its bounding box. */
function overviewPose(
    path: FlightPath,
    bearing: number,
    groundAt: (point: Point) => number,
    aspect: number,
): Pose {
    const xs = path.points.map(([x]) => x);
    const ys = path.points.map(([, y]) => y);
    const centre: Point = [
        (Math.min(...xs) + Math.max(...xs)) / 2,
        (Math.min(...ys) + Math.max(...ys)) / 2,
    ];
    const span = Math.max(
        Math.max(...xs) - Math.min(...xs),
        Math.max(...ys) - Math.min(...ys),
    );
    const samples = [
        ...path.points.filter((_, i) => i % 10 === 0),
        path.points.at(-1)!,
    ];
    const radians = (bearing * Math.PI) / 180;
    const at = (altitude: number): Pose => {
        const back = altitude * Math.tan((MIN_PITCH * Math.PI) / 180);
        const [lon, lat] = unproject(
            centre[0] - Math.sin(radians) * back,
            centre[1] - Math.cos(radians) * back,
        );

        return { lon, lat, altitude, bearing, pitch: MIN_PITCH };
    };
    let altitude = Math.max(span * 0.4, 600);

    // Higher until every part of the route is in the frame.
    while (
        altitude < 100_000 &&
        !samples.every((point) =>
            fits(
                inFrame(at(altitude), point, groundAt(point), aspect),
                LEAD_MARGIN,
            ),
        )
    ) {
        altitude *= 1.15;
    }

    return at(altitude);
}

/**
 * The camera of a flight: rises from the overview, follows the route at a steady speed, then pulls back to the overview
 * and holds. The lead (the point the flight has reached) and the next 200 m of route stay in the frame all the time:
 * the camera flies 120 m behind the lead and 40 m to its side, turns at most 20° a second, rises over a building in
 * the way, and when the frame still cannot hold them tilts down to 35° and then draws back.
 */
export function flightCamera(path: FlightPath, cars: number) {
    const seconds = flightSeconds(cars);
    const travelEnd = seconds - PULL_BACK;
    const headingAt = (d: number) =>
        bearingOf(pointAlong(path, d), pointAlong(path, d + AHEAD));
    let heading = headingAt(0);
    let height = HEIGHT;
    let goal = HEIGHT;
    let clearFor = 0;
    let last: Pose | null = null;

    const overviews = new Map<string, Pose>();

    /** The overview for a bearing and a frame, worked out once: it tries many heights. */
    const overview = (
        bearing: number,
        groundAt: (point: Point) => number,
        aspect: number,
    ): Pose => {
        const key = `${bearing.toFixed(1)} ${aspect.toFixed(3)}`;
        const pose =
            overviews.get(key) ?? overviewPose(path, bearing, groundAt, aspect);

        overviews.set(key, pose);

        return pose;
    };

    const follow = (
        d: number,
        terrainAt: (point: Point) => number,
        boxes: Box[],
        step: number,
        aspect: number,
    ): Pose => {
        // The framing asks for the same points many times.
        const heights = new Map<Point, number>();
        const groundAt = (point: Point) =>
            heights.get(point) ??
            heights.set(point, terrainAt(point)).get(point)!;
        const lead = pointAlong(path, d);
        const stretch = [50, 100, 150, 200].map((ahead) =>
            pointAlong(path, d + ahead),
        );
        const radians = (heading * Math.PI) / 180;
        const [ahead, side] = [
            [Math.sin(radians), Math.cos(radians)],
            [Math.cos(radians), -Math.sin(radians)],
        ];
        const eyeAt = (back: number): Point => [
            lead[0] - ahead[0] * back + side[0] * SIDE,
            lead[1] - ahead[1] * back + side[1] * SIDE,
        ];
        const needed = Math.max(
            clearHeight(eyeAt(BEHIND), lead, boxes),
            clearHeight(eyeAt(BEHIND), stretch.at(-1)!, boxes),
        );

        // Up at once to what is needed, down only after a while clear.
        clearFor = needed >= goal ? 0 : clearFor + step;

        if (needed >= goal || clearFor >= STAY_UP) {
            goal = needed;
        }

        height += (goal - height) * Math.min(1, (3 * step) / LIFT_TIME);

        const turn =
            last === null
                ? null
                : { from: last.bearing, limit: MAX_TURN * step };

        // The next stretch with the lead, else the lead alone; nearer first.
        for (const inView of [stretch, [lead]]) {
            for (let back = BEHIND; back <= MAX_BACK; back += 20) {
                const eye = eyeAt(back);
                const pose = framed(
                    eye,
                    groundAt(eye) + height,
                    lead,
                    inView,
                    groundAt,
                    aspect,
                    turn,
                );

                if (pose !== null) {
                    return pose;
                }
            }
        }

        // Never seen in the tests.
        const eye = eyeAt(BEHIND);
        const [lon, lat] = unproject(...eye);

        return {
            lon,
            lat,
            altitude: groundAt(eye) + height,
            bearing: bearingOf(eye, lead),
            pitch: LOWEST_PITCH,
        };
    };

    /** A mix of two cameras; when it loses the lead, the mixed eye looks at the lead instead. */
    const between = (
        a: Pose,
        b: Pose,
        t: number,
        lead: Point,
        groundAt: (point: Point) => number,
        aspect: number,
    ): Pose => {
        const pose = mixPose(a, b, t);

        return fits(inFrame(pose, lead, groundAt(lead), aspect), LEAD_MARGIN)
            ? pose
            : (framed(
                  project(pose.lon, pose.lat),
                  pose.altitude,
                  lead,
                  [lead],
                  groundAt,
                  aspect,
              ) ?? pose);
    };

    return {
        seconds,
        /** Back to the start, for a replay. */
        reset() {
            heading = headingAt(0);
            height = goal = HEIGHT;
            clearFor = 0;
            last = null;
        },
        /**
         * The camera at a time of the flight. `step` is the time since the last call, `groundAt` the terrain height,
         * `boxes` the buildings near the route and `aspect` the width of the frame over its height.
         */
        at(
            time: number,
            step: number,
            groundAt: (point: Point) => number,
            boxes: Box[],
            aspect = 16 / 9,
        ): Pose {
            if (time < RISE) {
                return between(
                    overview(headingAt(0), groundAt, aspect),
                    follow(0, groundAt, boxes, step, aspect),
                    ease(Math.max(time, 0) / RISE),
                    path.points[0],
                    groundAt,
                    aspect,
                );
            }

            if (time <= travelEnd) {
                const d = distanceAt(path, cars, time);
                const turn = turnOf(heading, headingAt(d));
                const limit = MAX_TURN * step;
                heading =
                    (heading + Math.min(Math.max(turn, -limit), limit) + 360) %
                    360;
                last = follow(d, groundAt, boxes, step, aspect);

                return last;
            }

            const end =
                last ?? follow(path.length, groundAt, boxes, step, aspect);

            return between(
                end,
                overview(end.bearing, groundAt, aspect),
                ease(Math.min((time - travelEnd) / PULL_BACK, 1)),
                path.points.at(-1)!,
                groundAt,
                aspect,
            );
        },
    };
}
