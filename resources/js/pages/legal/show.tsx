import { Head } from '@inertiajs/react';
import { SheetHeading, TableSheet } from '@/components/shell/table-sheet';

/** The privacy notice, the terms or the credits, as the server renders them from Markdown in the language in use. */
export default function Show({
    title,
    content,
}: {
    title: string;
    content: string;
}) {
    return (
        <>
            <Head title={title} />
            <TableSheet className="flex flex-col gap-6">
                <SheetHeading>{title}</SheetHeading>
                <div
                    // A table may be wider than the lines of text, and scrolls inside itself.
                    className="flex flex-col gap-3 text-body wrap-break-word [&_a]:rounded-sm [&_a]:text-link [&_a]:underline [&_a]:underline-offset-4 [&_a]:focus-visible:focus-table [&_blockquote]:border-s-4 [&_blockquote]:border-line [&_blockquote]:ps-3 [&_code]:text-small [&_h2]:mt-3 [&_h2]:text-body [&_h2]:font-semibold [&_table]:block [&_table]:overflow-x-auto [&_table]:text-small [&_td]:py-1 [&_td]:pe-3 [&_td]:align-top [&_th]:pe-3 [&_th]:text-start [&_ul]:flex [&_ul]:list-disc [&_ul]:flex-col [&_ul]:gap-2 [&_ul]:ps-5 [&>:not(table)]:max-w-[68ch]"
                    // From the Markdown files in resources/markdown, with any HTML in them stripped.
                    dangerouslySetInnerHTML={{ __html: content }}
                />
            </TableSheet>
        </>
    );
}
