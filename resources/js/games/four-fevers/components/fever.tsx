import type { SVGProps } from 'react';
import { cn } from '@/lib/utils';
import type { Fever } from '../types';

/** Each in a box of 24. A burst with eight uneven spikes, a long shard, a clump with three lobes and a broken ring. */
const SHAPES: Record<Fever, string> = {
    ember: 'M12 0L13.9 7L20.2 3.6L17.2 9.9L24 12.2L17.3 14.3L19.6 20L13.7 17L11.6 23.4L9.8 17L3.6 20.4L6.8 14.1L0.6 11.6L6.9 9.7L4.5 4.2L10.1 7Z',
    glass: 'M13.6 0L18.4 6.4L17 17.4L10.6 24L5.8 17.8L7.2 6.6Z',
    moss: 'M12 1a5.9 5.9 0 0 1 5.7 7.6a5.9 5.9 0 1 1 -5.7 9.9a5.9 5.9 0 1 1 -5.7 -9.9A5.9 5.9 0 0 1 12 1Z',
    static: 'M13.6 1.1A11 11 0 0 1 22.9 10.4L17.4 11.2A5.5 5.5 0 0 0 12.8 6.6ZM22.9 13.6A11 11 0 0 1 13.6 22.9L12.8 17.4A5.5 5.5 0 0 0 17.4 12.8ZM10.4 22.9A11 11 0 0 1 1.1 13.6L6.6 12.8A5.5 5.5 0 0 0 11.2 17.4ZM1.1 10.4A11 11 0 0 1 10.4 1.1L11.2 6.6A5.5 5.5 0 0 0 6.6 11.2Z',
};

export function feverColor(fever: Fever): string {
    return `var(--color-fever-${fever})`;
}

/** The shape of a fever, in the colour of the text around it. The text beside it names the fever. */
export function FeverShape({
    fever,
    className,
    ...props
}: { fever: Fever } & SVGProps<SVGSVGElement>) {
    return (
        <svg
            viewBox="0 0 24 24"
            aria-hidden
            data-fever={fever}
            className={cn('size-4 shrink-0', className)}
            {...props}
        >
            <path d={SHAPES[fever]} fill="currentColor" />
        </svg>
    );
}

/** A card with an exclamation mark: an event, beside the four shapes. */
export function EventShape({ className }: { className?: string }) {
    return (
        <svg
            viewBox="0 0 24 24"
            aria-hidden
            className={cn('size-4 shrink-0', className)}
            strokeWidth={2.5}
        >
            <path
                d="M4.5 1.5H19.5V22.5H4.5ZM12 6V13.5M12 16.5V19"
                fill="none"
                stroke="currentColor"
            />
        </svg>
    );
}
