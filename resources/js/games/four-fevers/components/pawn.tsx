import type { SVGProps } from 'react';
import { playerColor } from '@/components/game/badges';
import { cn } from '@/lib/utils';
import type { Role } from '../types';
import { RoleSymbol } from './role-symbol';

/** The shape of each seat, as on the seat markers of the platform, filling a box of 24. */
const SHAPES = [
    'M12 2.5a9.5 9.5 0 1 0 0 19a9.5 9.5 0 1 0 0 -19Z',
    'M12 2.5L22 21H2Z',
    'M3 3H21V21H3Z',
    'M12 1L23 12L12 23L1 12Z',
];

/** The flat pawn of a seat: its colour and its shape. On the map it only stands in for the 3D one. The text beside it names the player. */
export function Pawn({
    seat,
    className,
    ...props
}: { seat: number } & SVGProps<SVGSVGElement>) {
    return (
        <svg
            viewBox="0 0 24 24"
            aria-hidden
            className={cn('shrink-0 overflow-visible', className)}
            {...props}
        >
            <path
                d={SHAPES[seat]}
                fill={playerColor(seat)}
                strokeWidth={2.5}
                strokeLinejoin="round"
                className="stroke-key"
            />
        </svg>
    );
}

/** The pawn in a list, with the symbol of its role beside it: on so small a shape neither could be read. */
export function RolePawn({
    seat,
    role,
    className,
}: {
    seat: number;
    role: Role;
    className?: string;
}) {
    return (
        <span className={cn('flex shrink-0 items-center gap-1', className)}>
            <Pawn seat={seat} className="size-4" />
            <RoleSymbol role={role} />
        </span>
    );
}
