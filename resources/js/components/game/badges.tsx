import { Asterisk, Bike, CarTaxiFront, Ship } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { SVGProps } from 'react';
import { cn } from '@/lib/utils';
import type { VehicleType } from '@/types/game';

const ICONS: Partial<Record<VehicleType | 'any', LucideIcon>> = {
    ferry: Ship,
    bike: Bike,
    taxi: CarTaxiFront,
    any: Asterisk,
};

const SEAT_SHAPES = [
    'M12 6a6 6 0 1 0 0 12a6 6 0 1 0 0 -12Z',
    'M12 6L18 17H6Z',
    'M7 7H17V17H7Z',
    'M12 5L19 12L12 19L5 12Z',
    'M10 6H14V10H18V14H14V18H10V14H6V10H10Z',
];

export function typeColor(type: VehicleType | null): string {
    return `var(--color-type-${type ?? 'any'})`;
}

export function playerColor(seat: number): string {
    return `var(--color-player-${seat})`;
}

/** Whether the badge of a type is a circle. The others are squares with round corners. */
export function isRoundBadge(type: VehicleType | null): boolean {
    return type === null || ICONS[type] === undefined;
}

/** The symbol of a vehicle type, or of a route that any type can pay. Also used inside the SVG of the board, which needs a larger symbol. */
export function TypeBadge({
    type,
    isOnBoard = false,
    className,
    ...props
}: {
    type: VehicleType | null;
    isOnBoard?: boolean;
} & Omit<SVGProps<SVGSVGElement>, 'type'>) {
    const Icon = ICONS[type ?? 'any'];
    const size = isOnBoard ? 22 : 28;
    const iconSize = isOnBoard ? 16 : 18;

    return (
        <svg
            viewBox={`0 0 ${size} ${size}`}
            aria-hidden
            className={cn(
                'shrink-0 text-game-navy',
                !isOnBoard && 'size-7',
                className,
            )}
            {...props}
        >
            <rect
                x={0.5}
                y={0.5}
                width={size - 1}
                height={size - 1}
                rx={isRoundBadge(type) ? size / 2 : 6}
                fill={typeColor(type)}
                stroke="currentColor"
            />
            {Icon ? (
                <Icon
                    x={(size - iconSize) / 2}
                    y={(size - iconSize) / 2}
                    size={iconSize}
                />
            ) : (
                <text
                    x={size / 2}
                    y={size / 2}
                    dy="0.35em"
                    textAnchor="middle"
                    fill="currentColor"
                    fontSize={16}
                    fontWeight={600}
                >
                    {type}
                </text>
            )}
        </svg>
    );
}

/** The number or the sign alone, in the colour of the text around it, for a card that has the colour beside it. */
export function TypeSymbol({ type }: { type: VehicleType }) {
    const Icon = ICONS[type];

    return Icon ? <Icon aria-hidden className="size-5.5" /> : type;
}

export function PlayerMarker({
    seat,
    className,
    ...props
}: { seat: number } & Omit<SVGProps<SVGSVGElement>, 'type'>) {
    return (
        <svg
            viewBox="0 0 24 24"
            aria-hidden
            className={cn('shrink-0 text-game-navy', className)}
            {...props}
        >
            <circle
                cx={12}
                cy={12}
                r={11}
                fill={playerColor(seat)}
                stroke="currentColor"
                strokeWidth={2}
            />
            <path d={SEAT_SHAPES[seat]} fill="currentColor" />
        </svg>
    );
}
