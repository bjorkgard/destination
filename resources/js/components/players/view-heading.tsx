import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

const VIEW_HEADING_ID = 'view-heading';

/** The page keeps its place, because the reader may have come from a row further down. */
export function focusViewHeading() {
    document.getElementById(VIEW_HEADING_ID)?.focus({ preventScroll: true });
}

export function isViewHeadingFocused(): boolean {
    return document.activeElement?.id === VIEW_HEADING_ID;
}

/** The heading of what the profile shows now, one game or all of them. It takes the focus when that changes. */
export function ViewHeading({
    className,
    children,
}: {
    className?: string;
    children: ReactNode;
}) {
    return (
        <h2
            id={VIEW_HEADING_ID}
            tabIndex={-1}
            className={cn(
                'rounded-sheet text-heading wrap-anywhere outline-none focus-visible:focus-table',
                className,
            )}
        >
            {children}
        </h2>
    );
}
