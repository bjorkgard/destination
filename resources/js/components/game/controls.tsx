import { Link } from '@inertiajs/react';
import type { ComponentProps, KeyboardEvent, ReactNode } from 'react';
import { Button, buttonVariants } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { cn } from '@/lib/utils';

export const PANEL_HEADING_ID = 'panel-heading';

export const focusRing =
    'outline-none focus-visible:ring-[3px] focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-white';

/** A whole row that can be pressed. The border is always there, so that nothing moves when a row is selected. */
export const rowClass = cn(
    'flex min-h-14 w-full items-center gap-3 rounded-lg border-2 border-transparent px-2 py-1 text-start transition-colors hover:bg-game-tint max-[20rem]:flex-wrap',
    focusRing,
);

/** The names in a row. With very large text they get a line of their own. */
export const rowNameClass =
    'min-w-0 flex-1 wrap-break-word max-[20rem]:basis-full';

const buttonClass = cn(
    'h-auto min-h-11 px-4 text-base whitespace-normal shadow-none transition-colors has-[>svg]:px-4 aria-disabled:cursor-not-allowed aria-disabled:opacity-50',
    focusRing,
);

/** A key that is held down must not press whatever control comes next. */
export function ignoreHeldEnter(event: KeyboardEvent) {
    if (event.key === 'Enter' && event.repeat) {
        event.preventDefault();
    }
}

/** What the panels need to send a move. */
export type Moves = {
    /** The position of the action that is being sent. */
    pending: number | null;
    send: (action: number) => void;
    /** Only in the guide, which waits for one move and sends nothing. */
    guide?: {
        /** The position of the action the step waits for, or null while it waits for none. */
        expected: number | null;
        /** Why another choice cannot be made. */
        hint: string | null;
    };
};

/** A button that keeps its focus while it is disabled, and shows a spinner while its own move is being sent. */
export function GameButton({
    isDisabled = false,
    isBusy = false,
    variant,
    className,
    onClick,
    children,
    ...props
}: ComponentProps<typeof Button> & {
    isDisabled?: boolean;
    isBusy?: boolean;
}) {
    const isInactive = isDisabled || isBusy;

    return (
        <Button
            type="button"
            variant={variant}
            aria-disabled={isInactive || undefined}
            onClick={isInactive ? undefined : onClick}
            className={cn(
                buttonClass,
                variant === 'ghost' && 'text-game-blue hover:text-game-blue',
                className,
            )}
            {...props}
        >
            {isBusy && <BusySpinner />}
            {children}
        </Button>
    );
}

/** A link that is the main thing to do. */
export function LinkButton({
    className,
    ...props
}: ComponentProps<typeof Link>) {
    return (
        <Link
            className={cn(buttonVariants(), buttonClass, className)}
            {...props}
        />
    );
}

export function BusySpinner({ className }: { className?: string }) {
    return <Spinner aria-hidden className={cn('size-5', className)} />;
}

export function PanelHeading({ className, ...props }: ComponentProps<'h2'>) {
    return (
        <h2
            id={PANEL_HEADING_ID}
            tabIndex={-1}
            className={cn(
                'rounded-sm text-base/5.5 font-semibold',
                focusRing,
                className,
            )}
            {...props}
        />
    );
}

/** Keeps the main button of a panel in view while the rest scrolls. Not where the page scrolls, as it would hide the focus there. */
export function StickyAction({
    className,
    children,
}: {
    className?: string;
    children: ReactNode;
}) {
    return (
        <div
            className={cn(
                'sticky -bottom-4 -mx-4 -mb-4 bg-white px-4 pt-2 pb-4 short:static',
                className,
            )}
        >
            {children}
        </div>
    );
}
