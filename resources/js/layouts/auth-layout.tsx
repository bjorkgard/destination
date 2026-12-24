import { usePage } from '@inertiajs/react';
import type { ReactNode } from 'react';
import { useRef } from 'react';
import { SHELL_COLUMN } from '@/components/shell/platform-bar';
import { Die } from '@/components/table/die';
import { PaperPanel } from '@/components/table/paper-panel';
import { TableSurface } from '@/components/table/table-surface';
import { useArrival } from '@/hooks/use-arrival';
import { cn } from '@/lib/utils';

/** The pages that let people in: one sheet on the wooden table under the lamp, with a die beside it on wide screens. */
export default function AuthLayout({
    title = '',
    description = '',
    children,
}: {
    title?: string;
    description?: string;
    children: ReactNode;
}) {
    const { component } = usePage();

    return (
        <TableSurface
            lamp={{ target: 'sheet', pool: 'area', isDown: false }}
            className="grow"
        >
            <div
                className={cn(
                    SHELL_COLUMN,
                    'flex items-start gap-16 py-6 sm:py-10',
                )}
            >
                <div data-lamp="sheet" className="w-full max-w-[28rem] min-w-0">
                    <PaperPanel className="flex flex-col gap-6 p-4 wrap-break-word sm:p-6">
                        <div className="flex flex-col gap-2">
                            {/* This layout stays between two auth pages. The key makes each arrival a new heading. */}
                            <SheetTitle key={component}>{title}</SheetTitle>
                            {description && (
                                <p className="text-body text-ink-soft">
                                    {description}
                                </p>
                            )}
                        </div>
                        {children}
                    </PaperPanel>
                </div>
                <div aria-hidden className="hidden pt-24 lg:block">
                    <Die value={5} rollId="still" />
                </div>
            </div>
        </TableSurface>
    );
}

/** It takes the focus after a visit, unless a field of the page has taken it with autoFocus. */
function SheetTitle({ children }: { children: string }) {
    const heading = useRef<HTMLHeadingElement>(null);

    useArrival(() => {
        if (!document.activeElement?.matches('input, select, textarea')) {
            heading.current?.focus();
        }
    });

    return (
        <h1
            ref={heading}
            tabIndex={-1}
            className="max-w-full self-start rounded-sheet text-heading hyphens-auto outline-none focus-visible:focus-table"
        >
            {children}
        </h1>
    );
}
