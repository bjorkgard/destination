import type { PropsWithChildren } from 'react';
import { PaperPanel } from '@/components/table/paper-panel';

/** For when the button that had the focus is gone. The lamp follows. */
export function focusTopic(name: string) {
    document.getElementById(`${name}-heading`)?.focus();
}

/** One subject of a settings page, on a sheet of its own. The settings layout aims the lamp at it by its name. */
export function SettingsTopic({
    name,
    id,
    title,
    description,
    children,
}: PropsWithChildren<{
    /** Its data-lamp. No two topics on a page share one. The heading is `${name}-heading`, and can take the focus. */
    name: string;
    /** For an address that leads here by its hash. */
    id?: string;
    title: string;
    description?: string;
}>) {
    const headingId = `${name}-heading`;

    return (
        <section
            id={id}
            data-lamp={name}
            aria-labelledby={headingId}
            className="scroll-mt-6"
        >
            <PaperPanel className="flex flex-col gap-6 p-4 wrap-break-word sm:p-6">
                <div className="flex flex-col gap-2">
                    <h2
                        id={headingId}
                        tabIndex={-1}
                        className="max-w-full self-start rounded-sheet text-heading hyphens-auto outline-none focus-visible:focus-table"
                    >
                        {title}
                    </h2>
                    {description && (
                        <p className="text-body text-ink-soft">{description}</p>
                    )}
                </div>
                {children}
            </PaperPanel>
        </section>
    );
}
