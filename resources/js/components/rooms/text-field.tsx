import { useEffect, useRef } from 'react';
import type { ComponentProps } from 'react';
import { focusRing } from '@/components/game/controls';
import InputError from '@/components/input-error';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';

export const inputClass = cn(
    'h-auto min-h-11 text-base shadow-none md:text-base',
    focusRing,
    // The component has a weaker ring of its own for a wrong value.
    'aria-invalid:ring-ring dark:aria-invalid:ring-ring',
);

/** A field with its help and its error. The field takes the focus when an error appears. */
export function TextField({
    id,
    label,
    help,
    error,
    className,
    ...props
}: ComponentProps<typeof Input> & {
    id: string;
    label: string;
    help: string;
    /** It goes away at the next try, so the same error twice moves the focus twice. */
    error: string | undefined;
}) {
    const input = useRef<HTMLInputElement>(null);

    useEffect(() => {
        if (error !== undefined) {
            input.current?.focus();
        }
    }, [error]);

    return (
        <div className="flex flex-col gap-2">
            <Label htmlFor={id} className="text-base/5.5">
                {label}
            </Label>
            <Input
                ref={input}
                id={id}
                aria-describedby={
                    error === undefined
                        ? `${id}-help`
                        : `${id}-help ${id}-error`
                }
                aria-invalid={error !== undefined || undefined}
                className={cn(inputClass, className)}
                {...props}
            />
            <p id={`${id}-help`} className="text-sm text-game-muted">
                {help}
            </p>
            <InputError
                id={`${id}-error`}
                role="alert"
                message={error}
                className="text-game-danger dark:text-game-danger"
            />
        </div>
    );
}
