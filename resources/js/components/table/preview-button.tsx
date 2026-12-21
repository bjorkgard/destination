import type { ComponentProps } from 'react';

/** The plain button of the preview page. While disabled it keeps its focus, as GameButton does. */
export function PreviewButton({
    isPressed,
    isDisabled = false,
    onClick,
    children,
}: Pick<ComponentProps<'button'>, 'onClick' | 'children'> & {
    /** Only for a button that is on or off. */
    isPressed?: boolean;
    isDisabled?: boolean;
}) {
    return (
        <button
            type="button"
            aria-pressed={isPressed}
            aria-disabled={isDisabled || undefined}
            onClick={isDisabled ? undefined : onClick}
            className="min-h-11 rounded-enamel border border-key bg-card-stock px-1 text-sm leading-tight font-medium text-key outline-offset-2 outline-ink focus-visible:outline-3 aria-disabled:cursor-not-allowed aria-disabled:opacity-50 aria-pressed:bg-enamel aria-pressed:text-white aria-pressed:underline"
        >
            {children}
        </button>
    );
}
