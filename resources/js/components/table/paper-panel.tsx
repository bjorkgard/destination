import { useState } from 'react';
import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

export type PaperPanelProps = Omit<ComponentProps<'div'>, 'hidden'> & {
    /** Slides in when it opens. Leave it out for a panel that is always there, and a panel open from the start stands still. */
    isOpen?: boolean;
};

/**
 * A sheet of paper to read or fill in. For the open topic, name it in data-lamp and aim the lamp of the TableSurface at
 * it. Put data-lamp on a wrapper if it uses isOpen, or the lamp measures the sheet on its way in and stands beside it.
 *
 * @example
 * <PaperPanel data-lamp="rules" className="p-6">Draw two cards, or claim a route.</PaperPanel>
 */
export function PaperPanel({
    isOpen = true,
    className,
    ...props
}: PaperPanelProps) {
    const [hasBeenClosed, setHasBeenClosed] = useState(!isOpen);

    if (!isOpen && !hasBeenClosed) {
        setHasBeenClosed(true);
    }

    return (
        <div
            hidden={!isOpen}
            className={cn(
                // The shadow is hard to see on dark wood, so the evening draws the edge.
                'rounded-sheet border border-transparent bg-sheet text-ink shadow-rest [--focus-gap:var(--color-sheet)] dark:border-line',
                hasBeenClosed &&
                    'transition-[opacity,translate] duration-(--time-move) ease-in-out starting:translate-y-4 starting:opacity-0',
                className,
            )}
            {...props}
        />
    );
}
