import { Land } from '@/components/game/board-shapes';
import { t } from '@/lib/i18n';
import type { GameMap, Rules } from '@/types/game';
import largeAvif from '../../board-2400.avif';
import largeWebp from '../../board-2400.webp';
import smallAvif from '../../board-1200.avif';
import smallWebp from '../../board-1200.webp';
import { DETAIL_SCALE, FRAME, SIGN, shownSize } from '../../lib/board-view';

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
    frame,
    hasSign,
}: {
    map: GameMap;
    rules: Rules;
    scale: number;
    frame: number;
    /** False where the board buttons would lie over the sign. */
    hasSign: boolean;
}) {
    const { width, height } = shownSize(frame);
    const viewBox = `${-frame} ${-frame} ${width} ${height}`;
    const sizes = `${Math.round(shownSize(0).width * scale)}px`;

    return (
        <div
            aria-hidden
            // A print with its own colours, whose contrast is checked.
            className="pointer-events-none absolute inset-0 -z-2 forced-color-adjust-none select-none"
        >
            <svg viewBox={viewBox} className="absolute inset-0 size-full">
                <rect {...shownSize(0)} className="fill-(--color-sea)" />
                <Land map={map} />
            </svg>
            <div className="absolute" style={{ inset: frame * scale }}>
                <picture className="contrast-more:hidden forced-colors:hidden">
                    <source
                        type="image/avif"
                        srcSet={`${smallAvif} 1200w, ${largeAvif} 2400w`}
                        sizes={sizes}
                    />
                    <img
                        // Before the address, or the browser starts to load at once.
                        sizes={sizes}
                        srcSet={`${smallWebp} 1200w, ${largeWebp} 2400w`}
                        src={smallWebp}
                        alt=""
                        draggable={false}
                        // No width: with both sides set, Chrome shows a broken picture as a frame with an icon.
                        className="absolute inset-0 h-full max-w-none"
                    />
                </picture>
            </div>
            <svg viewBox={viewBox} className="absolute inset-0 size-full">
                {frame > 0 && <Frame />}
                {hasSign && scale >= SIGN_SCALE && <Sign />}
                {scale >= DETAIL_SCALE && <PointsTable rules={rules} />}
            </svg>
        </div>
    );
}

/** A rectangle whose sides lie this far outside the map. */
function around(distance: number) {
    return { x: -distance, y: -distance, ...shownSize(distance) };
}

/** Tram rail round the map, under the score track: sleepers, two rails and a copper plate in each corner. */
function Frame() {
    const middle = FRAME / 2;
    const { width, height } = shownSize(0);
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
            {/* The way round is 514 times one sleeper and its gap. */}
            <rect
                {...around(middle)}
                strokeWidth={22}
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
