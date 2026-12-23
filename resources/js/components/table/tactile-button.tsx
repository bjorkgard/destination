import { Link } from '@inertiajs/react';
import type { InertiaLinkProps } from '@inertiajs/react';
import type { ComponentProps, MouseEvent, ReactNode } from 'react';
import { Spinner } from '@/components/ui/spinner';
import { cn } from '@/lib/utils';
import { buttonState } from './states';

export type TactileButtonProps = {
    /** Blue is the main action, white the second, and red destroys something. */
    variant?: 'blue' | 'white' | 'red';
} & (
    | (Omit<ComponentProps<'button'>, 'disabled'> & {
          href?: undefined;
          /** Keeps its focus. The reason stands in text beside it. */
          isDisabled?: boolean;
          /** Its own move is being sent. */
          isBusy?: boolean;
      })
    // A link is never disabled. Draw a button instead.
    | (Omit<InertiaLinkProps, 'disabled' | 'href'> & {
          href: NonNullable<InertiaLinkProps['href']>;
          isDisabled?: never;
          isBusy?: never;
      })
);

/** The line and the shine keep inside the padding, so that no text ever stands on them. */
const ENAMEL = cn(
    'before:pointer-events-none before:absolute before:inset-0.5 before:rounded-[calc(var(--radius-enamel)-2px)] before:border before:border-current',
    'after:pointer-events-none after:absolute after:inset-x-1 after:top-1 after:h-1.5 after:rounded-t-[calc(var(--radius-enamel)-4px)] after:bg-linear-to-b after:to-transparent after:opacity-50 hover:after:opacity-100',
    'cursor-pointer shadow-rest active:translate-x-px active:translate-y-0.5 active:shadow-none',
);

const VARIANTS = {
    blue: 'bg-enamel text-white after:from-white/50',
    // White cannot shine brighter, so it rests a little darker at the top.
    white: 'bg-enamel-white text-key after:from-key/20 after:opacity-100 hover:after:opacity-0',
    red: 'bg-enamel-red text-white after:from-white/50',
};

function plateClass(
    variant: 'blue' | 'white' | 'red',
    state: ReturnType<typeof buttonState>,
    className: string | undefined,
): string {
    return cn(
        'relative inline-flex min-h-12 min-w-11 touch-manipulation items-center justify-center rounded-enamel px-6 py-2.5 text-center text-label outline-none focus-visible:focus-table',
        'transition-transform duration-(--time-press) ease-out',
        state === 'disabled'
            ? 'bg-sheet-soft text-ink-soft forced-colors:text-[GrayText]'
            : [ENAMEL, VARIANTS[variant]],
        state !== 'resting' &&
            'cursor-not-allowed active:translate-none active:shadow-rest',
        state === 'disabled' && 'active:shadow-none',
        className,
    );
}

/**
 * An enamel plate to press. Give it an address and it is a link.
 *
 * @example
 * <TactileButton isBusy={isSending} onClick={claim}>Claim the route</TactileButton>
 */
export function TactileButton({
    variant = 'blue',
    ...props
}: TactileButtonProps) {
    if (props.href !== undefined) {
        const { className, children, ...link } = props;

        return (
            <Link
                className={plateClass(variant, 'resting', className)}
                {...link}
            >
                <Label>{children}</Label>
            </Link>
        );
    }

    const { isDisabled, isBusy, onClick, className, children, ...button } =
        props;
    const state = buttonState({ isDisabled, isBusy });

    return (
        <button
            type="button"
            aria-disabled={state !== 'resting' || undefined}
            onClick={state === 'resting' ? onClick : ignorePress}
            className={plateClass(variant, state, className)}
            {...button}
        >
            <Label isBusy={state === 'busy'}>{children}</Label>
        </button>
    );
}

/** The plate alone, for an object that is itself pressed. Its link or button carries the name. */
export function DrawnPlate({
    variant,
    children,
}: {
    variant: 'blue' | 'white';
    children: ReactNode;
}) {
    return (
        <span aria-hidden className={plateClass(variant, 'resting', undefined)}>
            <Label>{children}</Label>
        </span>
    );
}

/** Also keeps a form from being sent. */
function ignorePress(event: MouseEvent) {
    event.preventDefault();
}

/** The spinner hangs in the padding before the label, so that the button keeps its size. */
function Label({
    isBusy = false,
    children,
}: {
    isBusy?: boolean;
    children: ReactNode;
}) {
    return (
        <span className="relative inline-flex items-center gap-2">
            {isBusy && (
                <span className="absolute end-full top-1/2 me-1 -translate-y-1/2">
                    <Spinner />
                </span>
            )}
            {children}
        </span>
    );
}
