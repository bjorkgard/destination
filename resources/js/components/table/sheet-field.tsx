import { CircleAlert } from 'lucide-react';
import type { ComponentProps, ReactNode } from 'react';
import { cn } from '@/lib/utils';

/** A field on a sheet: 48 px high, with a thicker edge when its value is wrong. It replaces the look of ui/input. */
export const FIELD = cn(
    'h-auto min-h-12 w-full rounded-field border border-line bg-transparent px-3 text-body text-ink shadow-none outline-none focus-visible:focus-table md:text-body',
    'aria-invalid:border-2 aria-invalid:border-danger-text',
    'disabled:border-transparent disabled:text-ink-soft disabled:opacity-100',
);

/** What the control takes, so that its label, help and error belong to it. */
type FieldControl = {
    id: string;
    className: string;
    'aria-describedby': string | undefined;
    'aria-invalid': true | undefined;
};

export type SheetFieldProps = {
    id: string;
    label: string;
    help?: string;
    error?: string;
    children: (control: FieldControl) => ReactNode;
};

/**
 * One field of a form on a sheet of paper, with its label, help and error.
 *
 * @example
 * <SheetField id="email" label="Email address" error={errors.email}>
 *     {(control) => <input {...control} type="email" name="email" />}
 * </SheetField>
 */
export function SheetField({
    id,
    label,
    help,
    error,
    children,
}: SheetFieldProps) {
    const describedBy = [help && `${id}-help`, error && `${id}-error`]
        .filter(Boolean)
        .join(' ');

    return (
        <div className="flex flex-col gap-2">
            <label htmlFor={id} className="text-label">
                {label}
            </label>
            {children({
                id,
                className: FIELD,
                'aria-describedby': describedBy || undefined,
                'aria-invalid': error ? true : undefined,
            })}
            {help && (
                <p id={`${id}-help`} className="text-small text-ink-soft">
                    {help}
                </p>
            )}
            {error && <SheetError id={`${id}-error`}>{error}</SheetError>}
        </div>
    );
}

/** What went wrong, in text and with an icon, since colour is never the only signal. */
export function SheetError({
    className,
    children,
    ...props
}: ComponentProps<'p'>) {
    return (
        <p
            className={cn(
                'flex items-start gap-2 text-small text-danger-text',
                className,
            )}
            {...props}
        >
            <CircleAlert aria-hidden="true" className="size-5 shrink-0" />
            <span className="min-w-0 hyphens-auto">{children}</span>
        </p>
    );
}
