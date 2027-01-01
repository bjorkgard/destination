import { Land } from '@/components/game/board-shapes';
import { t } from '@/lib/i18n';
import type { GameMap, Rules } from '@/types/game';
import largeAvif from '../../board-2550.avif';
import largeWebp from '../../board-2550.webp';
import smallAvif from '../../board-1275.avif';
import smallWebp from '../../board-1275.webp';
import {
    DETAIL_SCALE,
    FRAME,
    NO_EDGE,
    SIGN,
    shownSize,
} from '../../lib/board-view';
import type { Edge } from '../../lib/board-view';

/** The picture is wider than the map, in board units: it has a strip of land on the right. */
const PICTURE_WIDTH = 1275;

/** Under this scale the small letters of the sign are only a blur. */
const SIGN_SCALE = 0.5;

/**
 * What lies under the routes: the flat map, the drawn map over it, and what is printed on and round that. The flat one
 * stays when the picture is slow or fails, or when the player wants more contrast. All of it lies outside the flow, so
 * nothing moves then, and under the lamp of the surface it is on, whose layers are at -z-1.
 */
export function BoardGround({
    map,
    rules,
    scale,
    edge,
    hasSign,
}: {
    map: GameMap;
    rules: Rules;
    scale: number;
    edge: Edge;
    /** False where the board buttons would lie over the sign. */
    hasSign: boolean;
}) {
    const { frame, strip } = edge;
    const { width, height } = shownSize(edge);
    const viewBox = `${-frame} ${-frame} ${width} ${height}`;
    const sizes = `${Math.round(PICTURE_WIDTH * scale)}px`;

    return (
        <div
            aria-hidden
            // A print with its own colours, whose contrast is checked.
            className="pointer-events-none absolute inset-0 -z-2 forced-color-adjust-none select-none"
        >
            <svg viewBox={viewBox} className="absolute inset-0 size-full">
                <rect {...shownSize(NO_EDGE)} className="fill-(--color-sea)" />
                {strip > 0 && (
                    // Under the land of the map, whose soft edge covers the joint.
                    <rect
                        x={shownSize(NO_EDGE).width}
                        width={strip}
                        height={shownSize(NO_EDGE).height}
                        className="fill-(--color-land)"
                    />
                )}
                <Land map={map} />
            </svg>
            <div
                // Cuts the picture off at the edge of the map, or of its strip, where the picture ends too.
                className="absolute overflow-hidden"
                style={{ inset: frame * scale }}
            >
                <picture className="contrast-more:hidden forced-colors:hidden">
                    <source
                        type="image/avif"
                        srcSet={`${smallAvif} 1275w, ${largeAvif} 2550w`}
                        sizes={sizes}
                    />
                    <img
                        // Before the address, or the browser starts to load at once.
                        sizes={sizes}
                        srcSet={`${smallWebp} 1275w, ${largeWebp} 2550w`}
                        src={smallWebp}
                        alt=""
                        draggable={false}
                        // No width: with both sides set, Chrome shows a broken picture as a frame with an icon.
                        className="absolute inset-0 h-full max-w-none"
                    />
                </picture>
            </div>
            <svg viewBox={viewBox} className="absolute inset-0 size-full">
                {frame > 0 && <Frame strip={strip} />}
                {hasSign && scale >= SIGN_SCALE && <Sign />}
                {scale >= DETAIL_SCALE && <PointsTable rules={rules} />}
            </svg>
        </div>
    );
}

/** How long one sleeper and its gap are, in board units. */
const SLEEPER = 8;

/** Tram rail round the map, under the score track: sleepers, two rails and a copper plate in each corner. */
function Frame({ strip }: { strip: number }) {
    /** A rectangle whose sides lie this far outside the map and its strip. */
    const around = (distance: number) => ({
        x: -distance,
        y: -distance,
        ...shownSize({ frame: distance, strip }),
    });
    const middle = FRAME / 2;
    const { width, height } = around(0);
    const track = around(middle);
    const wayRound = 2 * (track.width + track.height);
    const corners = [-middle, width + middle].flatMap((x) =>
        [-middle, height + middle].map((y) => ({ x, y })),
    );

    return (
        <g data-frame="" className="fill-none">
            <rect
                {...around(middle)}
                strokeWidth={FRAME}
                className="stroke-(--color-track-bed)"
            />
            <rect
                {...around(FRAME - 1.5)}
                strokeWidth={1.4}
                className="stroke-(--color-track-edge)"
            />
            <rect
                {...track}
                strokeWidth={22}
                // A whole number of sleepers, or two of them would meet where the way round ends.
                pathLength={Math.round(wayRound / SLEEPER) * SLEEPER}
                strokeDasharray="3 5"
                className="stroke-(--color-sleeper)"
            />
            {[22, 6].map((distance) => (
                <g key={distance}>
                    <rect
                        {...around(distance)}
                        strokeWidth={3.6}
                        className="stroke-(--color-strip)"
                    />
                    <rect
                        {...around(distance)}
                        strokeWidth={1.8}
                        className="stroke-(--color-rail)"
                    />
                </g>
            ))}
            <rect
                {...around(1.2)}
                strokeWidth={2.4}
                className="stroke-(--color-strip)"
            />
            {corners.map(({ x, y }) => (
                <g key={`${x} ${y}`} strokeWidth={2}>
                    <circle
                        cx={x}
                        cy={y}
                        r={12}
                        className="fill-(--color-copper) stroke-(--color-strip)"
                    />
                    <path
                        d={`M${x - 6} ${y}h12M${x} ${y - 6}v12`}
                        className="stroke-(--color-name-edge)"
                    />
                </g>
            ))}
        </g>
    );
}

/** The name of the game on a plate with cut corners, over a small rail. */
function Sign() {
    return (
        <g transform={`translate(${SIGN.x} ${SIGN.y})`} textAnchor="middle">
            <path
                d="M13 1H189q0 12 12 12V83q-12 0-12 12H13q0-12-12-12V13q12 0 12-12Z"
                strokeWidth={2}
                className="fill-(--color-plate) stroke-(--color-plate-edge)"
            />
            <path
                d="M16 5H186q2 9 11 11V80q-9 2-11 11H16q-2-9-11-11V16q9-2 11-11Z"
                className="fill-none stroke-(--color-plate-line)"
            />
            <text
                x={101}
                y={30}
                fontSize={16}
                fontWeight={600}
                letterSpacing={3}
                className="fill-on-board"
            >
                Destination
            </text>
            <text
                x={101}
                y={64}
                fontSize={37}
                fontWeight={700}
                strokeWidth={0.8}
                className="fill-(--color-copper) stroke-(--color-plate-edge)"
            >
                Göteborg
            </text>
            <path
                d="M28 77h146M28 82h146"
                className="stroke-(--color-plate-edge)"
            />
            <path
                d="M30 79.5H167"
                strokeWidth={9}
                strokeDasharray="1 7"
                className="stroke-(--color-plate-edge)"
            />
        </g>
    );
}

/** What a route gives, by how many cars it takes: a wagon for each car, and the points of the rules. */
function PointsTable({ rules }: { rules: Rules }) {
    return (
        <g
            // The picture leaves this place free: "the table of points" in resources/art/destination-goteborg/board.py.
            transform="translate(6 248)"
            fontSize={16}
            fontWeight={700}
            className="fill-on-board"
        >
            <rect
                x={0.7}
                y={0.7}
                width={144.6}
                height={150.6}
                rx={2}
                strokeWidth={1.4}
                className="fill-(--color-plate) stroke-(--color-plate-edge)"
            />
            <text x={73} y={20} textAnchor="middle">
                {t('Points')}
            </text>
            {Object.entries(rules.routePoints).map(([cars, points], row) => (
                <g key={cars} transform={`translate(10 ${42 + 20 * row})`}>
                    <path
                        data-wagons=""
                        d={Array.from(
                            { length: Number(cars) },
                            // The body, then two wheels.
                            (_, car) =>
                                `M${car * 15} -11h13v8h-2v2h-3v-2h-3v2h-3v-2h-2z`,
                        ).join('')}
                    />
                    <text x={126} textAnchor="end" className="tabular-nums">
                        {points}
                    </text>
                </g>
            ))}
        </g>
    );
}
