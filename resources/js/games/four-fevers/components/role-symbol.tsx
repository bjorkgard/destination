import type { ReactNode, SVGProps } from 'react';
import { cn } from '@/lib/utils';
import type { Role } from '../types';

/** Each in a box of 24. A card in a folder, two crossing arrows, a plaster, a hammer, a shield, an open book and a flask. */
const SHAPES: Record<Role, ReactNode> = {
    'contingency-planner': (
        <>
            <path d="M2 5H9.5L12 8H22V21H2Z" fill="currentColor" />
            <path
                d="M7 1.5H19V6"
                fill="none"
                stroke="currentColor"
                strokeWidth={2.4}
            />
        </>
    ),
    dispatcher: (
        <>
            <path
                d="M3 5.5H8L16 18.5H19M3 18.5H8L10.2 15M13.6 9.2L16 5.5H19"
                fill="none"
                stroke="currentColor"
                strokeWidth={3}
            />
            <path
                d="M17.5 0.8L24 5.5L17.5 10.2ZM17.5 13.8L24 18.5L17.5 23.2Z"
                fill="currentColor"
            />
        </>
    ),
    // Three parts, so that the ground shows in the two lines between them.
    medic: (
        <path
            d="M7.35 6.5V17.5H5A5.5 5.5 0 0 1 5 6.5ZM9.05 6.5H14.95V17.5H9.05ZM16.65 6.5H19A5.5 5.5 0 0 1 19 17.5H16.65Z"
            transform="rotate(-45 12 12)"
            fill="currentColor"
        />
    ),
    'operations-expert': (
        <path
            d="M4 2H16Q20.5 2 21.5 7.5H16V9H4ZM7.8 10.2H12.8V25H7.8Z"
            transform="rotate(45 12 12)"
            fill="currentColor"
        />
    ),
    'quarantine-specialist': (
        <path
            d="M12 0.8L22 4.2V11.5C22 17.6 17.6 21.6 12 23.4C6.4 21.6 2 17.6 2 11.5V4.2Z"
            fill="currentColor"
        />
    ),
    researcher: (
        <path
            d="M11 6C8.5 3.8 5 3.4 1 3.8V19.4C5 19 8.5 19.4 11 21.4ZM13 6C15.5 3.8 19 3.4 23 3.8V19.4C19 19 15.5 19.4 13 21.4Z"
            fill="currentColor"
        />
    ),
    scientist: (
        <>
            <path
                d="M7.5 1.6H16.5M9.6 2V9L2.8 20.4Q2 22.6 4.4 22.6H19.6Q22 22.6 21.2 20.4L14.4 9V2"
                fill="none"
                stroke="currentColor"
                strokeWidth={2.3}
            />
            <path d="M6.8 15.2H17.2L20 20.8H4Z" fill="currentColor" />
        </>
    ),
};

/** The symbol of a role, in the colour of the text around it. The text beside it names the role. */
export function RoleSymbol({
    role,
    className,
    ...props
}: { role: Role } & Omit<SVGProps<SVGSVGElement>, 'role'>) {
    return (
        <svg
            viewBox="0 0 24 24"
            aria-hidden
            data-role={role}
            className={cn('size-4 shrink-0', className)}
            {...props}
        >
            {SHAPES[role]}
        </svg>
    );
}
