import type { SVGProps } from 'react';
import { cn } from '@/lib/utils';

/** The flat research station: a white house with a dark door. On the map it only stands in for the 3D one. The text beside it names it. */
export function Station({ className, ...props }: SVGProps<SVGSVGElement>) {
    return (
        <svg
            viewBox="0 0 24 24"
            aria-hidden
            className={cn('shrink-0 overflow-visible', className)}
            {...props}
        >
            <path
                d="M12 1L23 11H20V23H4V11H1Z"
                strokeWidth={2.5}
                strokeLinejoin="round"
                className="fill-white stroke-key"
            />
            <path d="M9 14H15V23H9Z" className="fill-key" />
        </svg>
    );
}
