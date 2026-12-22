import type { PropsWithChildren } from 'react';
import {
    PAGE_HEADING_ID,
    focusPageHeading,
} from '@/components/rooms/page-heading';
import { SHELL_COLUMN } from '@/components/shell/platform-bar';
import { PaperPanel } from '@/components/table/paper-panel';
import { TableSurface } from '@/components/table/table-surface';
import { useArrival } from '@/hooks/use-arrival';
import { cn } from '@/lib/utils';

/** One sheet on the plain table, under the lamp: the layout of Settings, Admin, the profile and the legal pages. */
export function TableSheet({
    className,
    children,
}: PropsWithChildren<{ className?: string }>) {
    return (
        <TableSurface
            material="plain"
            lamp={{ target: 'sheet', pool: 'area', isDown: false }}
            className="grow"
        >
            <div className={cn(SHELL_COLUMN, 'py-6 sm:py-10')}>
                <div data-lamp="sheet">
                    <PaperPanel className={cn('p-4 sm:p-6', className)}>
                        {children}
                    </PaperPanel>
                </div>
            </div>
        </TableSurface>
    );
}

/** The heading on the sheet. Like PageHeading, it takes the focus after a visit. */
export function SheetHeading({
    className,
    children,
}: PropsWithChildren<{ className?: string }>) {
    useArrival(focusPageHeading);

    return (
        <h1
            id={PAGE_HEADING_ID}
            tabIndex={-1}
            className={cn(
                'mb-2 self-start rounded-sheet text-xl font-semibold tracking-tight wrap-anywhere outline-none focus-visible:focus-table',
                className,
            )}
        >
            {children}
        </h1>
    );
}
