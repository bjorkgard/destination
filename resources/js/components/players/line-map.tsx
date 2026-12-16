import type { CSSProperties } from 'react';
import { typeColor } from '@/components/game/badges';
import { StationName } from '@/components/game/board-shapes';
import { routeLine } from '@/lib/game';
import { claimTier } from '@/lib/profile';
import type { ClaimTier } from '@/lib/profile';
import { cn } from '@/lib/utils';
import type { ProfileMap } from '@/types/profile';
import { t } from '@/lib/i18n';

const PARALLEL_SHIFT = 7;

/** Line widths in pixels at any size, and the glow under the line. */
const TIER_LINES: Record<
    Exclude<ClaimTier, 0>,
    { width: number; glow: { width: number; opacity: number } | null }
> = {
    1: { width: 2, glow: null },
    2: { width: 4, glow: { width: 10, opacity: 0.35 } },
    3: { width: 6, glow: { width: 16, opacity: 0.5 } },
    4: { width: 8, glow: { width: 22, opacity: 0.7 } },
};

const TIER_STAGGER = 120;

const legend = (): { tier: ClaimTier; label: string }[] => [
    { tier: 0, label: t('Not claimed') },
    { tier: 1, label: t('1 time') },
    { tier: 2, label: t('2–3 times') },
    { tier: 3, label: t('4–9 times') },
    { tier: 4, label: t('10 times or more') },
];

/**
 * Every route the player ever claimed, thicker and brighter the more often. A picture: the route list is its text.
 */
export function LineMap({
    map,
    claims,
    label,
    describedBy,
    className,
}: {
    map: ProfileMap;
    claims: Record<string, number>;
    label: string;
    describedBy?: string;
    className?: string;
}) {
    const lines = map.routes
        .map((route) => {
            const line = routeLine(route, map, PARALLEL_SHIFT);
            const radians = (line.angle * Math.PI) / 180;

            return {
                route,
                tier: claimTier(claims[route.id] ?? 0),
                x1: line.x,
                y1: line.y,
                x2: line.x + line.length * Math.cos(radians),
                y2: line.y + line.length * Math.sin(radians),
            };
        })
        // Retired routes only for those who claimed them.
        .filter(({ route, tier }) => !route.retired || tier > 0)
        .sort((a, b) => a.tier - b.tier);
    const touched = new Set(
        lines.flatMap(({ route, tier }) =>
            tier > 0 ? [route.from, route.to] : [],
        ),
    );
    const named = new Set(
        Object.entries(claims)
            .sort(([, a], [, b]) => b - a)
            .slice(0, 3)
            .flatMap(([id]) => {
                const route = map.routes.find((route) => route.id === id);

                return route === undefined ? [] : [route.from, route.to];
            }),
    );

    return (
        <svg
            viewBox="0 0 1200 800"
            role="img"
            aria-label={label}
            aria-describedby={describedBy}
            className={cn('aspect-[3/2] w-full', className)}
        >
            <defs>
                <filter
                    id="route-glow"
                    x="-10%"
                    y="-10%"
                    width="120%"
                    height="120%"
                >
                    <feGaussianBlur stdDeviation={4} />
                </filter>
            </defs>
            {lines.map(({ route, tier, ...ends }) => {
                if (tier === 0) {
                    return (
                        <line
                            key={route.id}
                            {...ends}
                            strokeWidth={1.5}
                            vectorEffect="non-scaling-stroke"
                            className="stroke-game-control"
                        />
                    );
                }

                const color = typeColor(route.type);
                const { width, glow } = TIER_LINES[tier];
                const drawIn: CSSProperties = {
                    animationDelay: `${(tier - 1) * TIER_STAGGER}ms`,
                };

                if (route.retired) {
                    return (
                        <line
                            key={route.id}
                            {...ends}
                            stroke={color}
                            strokeWidth={1.5}
                            strokeDasharray="6 6"
                            vectorEffect="non-scaling-stroke"
                        />
                    );
                }

                return (
                    <g
                        key={route.id}
                        className="animate-draw-route"
                        style={drawIn}
                    >
                        {glow !== null && (
                            <line
                                {...ends}
                                stroke={color}
                                strokeWidth={glow.width}
                                strokeOpacity={glow.opacity}
                                strokeLinecap="round"
                                filter="url(#route-glow)"
                                vectorEffect="non-scaling-stroke"
                            />
                        )}
                        <line
                            {...ends}
                            stroke={color}
                            strokeWidth={width}
                            strokeLinecap="round"
                            vectorEffect="non-scaling-stroke"
                        />
                        {tier === 4 && (
                            <line
                                {...ends}
                                stroke="white"
                                strokeWidth={1}
                                vectorEffect="non-scaling-stroke"
                            />
                        )}
                    </g>
                );
            })}
            {map.stations.map((station) => (
                <circle
                    key={station.id}
                    cx={station.x}
                    cy={station.y}
                    r={5}
                    className={
                        touched.has(station.id)
                            ? 'fill-white'
                            : 'fill-game-control'
                    }
                />
            ))}
            <g className="hidden lg:inline">
                {map.stations
                    .filter((station) => named.has(station.id))
                    .map((station) => (
                        <StationName key={station.id} station={station} />
                    ))}
            </g>
        </svg>
    );
}

/** A short sample of each kind of line. */
export function LineMapLegend() {
    return (
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-game-on-navy-muted">
            {legend().map(({ tier, label }) => (
                <li key={tier} className="flex items-center gap-2">
                    <svg viewBox="0 0 24 12" aria-hidden className="h-3 w-6">
                        <line
                            x1={2}
                            y1={6}
                            x2={22}
                            y2={6}
                            strokeLinecap="round"
                            strokeWidth={
                                tier === 0 ? 1.5 : TIER_LINES[tier].width
                            }
                            className={
                                tier === 0
                                    ? 'stroke-game-control'
                                    : 'stroke-type-3'
                            }
                        />
                    </svg>
                    {label}
                </li>
            ))}
        </ul>
    );
}
