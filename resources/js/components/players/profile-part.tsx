import type { ReactNode } from 'react';

/** A part of what the profile shows of one game. Leave it out when it has nothing to show. */
export function ProfilePart({
    title,
    children,
}: {
    title: string;
    children: ReactNode;
}) {
    return (
        <section className="flex flex-col gap-3 text-body">
            <h3 className="font-semibold">{title}</h3>
            {children}
        </section>
    );
}
