import type { SVGProps } from 'react';
import { typeColor } from '@/components/game/badges';
import type { VehicleType } from '@/types/game';

/** The watercolour filter of a type, defined once on the page by WashFilters. */
export function washFilter(type: VehicleType): string {
    return `url(#wash-${type})`;
}

/** The pale background of a card. It reaches past the edges, so the bleeding filter leaves no gap there. */
export function Wash({ type }: { type: VehicleType }) {
    return (
        <rect
            x={-8}
            y={-8}
            width={176}
            height={96}
            fill={typeColor(type)}
            opacity={0.25}
            filter={washFilter(type)}
        />
    );
}

/** A painted part: the colour bleeds through the filter, and the outline over it stays sharp. */
export function Body({
    type,
    d,
    fill = typeColor(type),
}: {
    type: VehicleType;
    d: string;
    fill?: string;
}) {
    return (
        <>
            <path d={d} fill={fill} filter={washFilter(type)} />
            <path d={d} fill="none" stroke="currentColor" strokeWidth={2} />
        </>
    );
}

export function Windows(props: SVGProps<SVGPathElement>) {
    return (
        <path
            fill="var(--color-game-tint)"
            stroke="currentColor"
            strokeWidth={1.5}
            {...props}
        />
    );
}

/** Lines in the outline colour. */
export function Lines({
    width = 2,
    ...props
}: SVGProps<SVGPathElement> & { width?: number }) {
    return (
        <path
            fill="none"
            stroke="currentColor"
            strokeWidth={width}
            {...props}
        />
    );
}

export function Highlight(props: SVGProps<SVGPathElement>) {
    return <path fill="none" stroke="white" strokeWidth={1.5} {...props} />;
}

/** Wheels under a tram, with the rail they run on. */
export function Wheels({ xs, r = 3 }: { xs: number[]; r?: number }) {
    return (
        <>
            <path d="M0 64.5H160" stroke="currentColor" strokeWidth={1.5} />
            {xs.map((x) => (
                <circle key={x} cx={x} cy={64 - r} r={r} fill="currentColor" />
            ))}
        </>
    );
}

export type ArtProps = { type: VehicleType };
