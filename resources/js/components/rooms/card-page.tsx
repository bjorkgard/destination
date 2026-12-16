import { Head } from '@inertiajs/react';
import type { ComponentProps, ReactNode } from 'react';
import { LanguageSwitch } from '@/components/language-switch';
import { PageHeading } from '@/components/rooms/page-heading';

/** One white card on navy, as on the start page. */
export function CardPage({
    title,
    heading = title,
    banner,
    children,
    ...props
}: Omit<ComponentProps<'main'>, 'title' | 'className'> & {
    /** For the browser's tab. */
    title: string;
    heading?: ReactNode;
    banner?: ReactNode;
}) {
    return (
        <main
            className="game min-h-dvh px-4 py-6 wrap-break-word lg:py-16"
            {...props}
        >
            <Head title={title} />
            <div className="mx-auto -mt-4 mb-2 flex max-w-[30rem] justify-end lg:-mt-12">
                <LanguageSwitch className="text-white focus-visible:ring-white" />
            </div>
            <div className="mx-auto flex max-w-[30rem] flex-col gap-6 rounded-lg bg-white p-4 lg:p-6">
                {banner}
                <PageHeading>{heading}</PageHeading>
                {children}
            </div>
        </main>
    );
}
