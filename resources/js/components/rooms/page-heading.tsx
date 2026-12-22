import type { ReactNode } from 'react';
import { focusRing } from '@/components/game/controls';
import { useArrival } from '@/hooks/use-arrival';
import { cn } from '@/lib/utils';

export const PAGE_HEADING_ID = 'page-heading';

export function focusPageHeading() {
    document.getElementById(PAGE_HEADING_ID)?.focus();
}

/** It takes the focus after a visit. A text field would open the keyboard of a phone. */
export function PageHeading({ children }: { children: ReactNode }) {
    useArrival(focusPageHeading);

    return (
        <h1
            id={PAGE_HEADING_ID}
            tabIndex={-1}
            className={cn(
                'rounded-sm text-[1.75rem]/8.5 font-semibold wrap-break-word',
                focusRing,
            )}
        >
            {children}
        </h1>
    );
}
