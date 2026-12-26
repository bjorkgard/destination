import { Link } from '@inertiajs/react';
import type { ComponentProps, KeyboardEvent } from 'react';
import { Button, buttonVariants } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { cn } from '@/lib/utils';

export const focusRing =
    'outline-none focus-visible:ring-[3px] focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-white';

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

/** What a control needs to send a move. */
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
