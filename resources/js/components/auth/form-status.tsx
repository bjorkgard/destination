import { Check } from 'lucide-react';

/** What went well, above a form or beside its button. Always in the page, so that a text that comes later is announced. */
export function FormStatus({ children }: { children?: string | false }) {
    return (
        <p
            role="status"
            className="flex items-start gap-2 text-body text-success empty:sr-only"
        >
            {children && (
                <>
                    <Check
                        aria-hidden="true"
                        className="mt-1 size-5 shrink-0"
                    />
                    <span className="min-w-0 hyphens-auto">{children}</span>
                </>
            )}
        </p>
    );
}
