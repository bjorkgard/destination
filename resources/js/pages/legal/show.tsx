import { focusRing } from '@/components/game/controls';
import { LegalLinks } from '@/components/legal-links';
import { CardPage } from '@/components/rooms/card-page';

/** The privacy notice, the terms or the credits, as the server renders them from Markdown in the language in use. */
export default function Show({
    title,
    content,
}: {
    title: string;
    content: string;
}) {
    return (
        <CardPage title={title}>
            <div
                className="flex flex-col gap-3 text-base/6 [&_a]:rounded-sm [&_a]:underline [&_a]:underline-offset-4 [&_a]:outline-none [&_a]:focus-visible:ring-[3px] [&_a]:focus-visible:ring-ring [&_a]:focus-visible:ring-offset-2 [&_a]:focus-visible:ring-offset-white [&_blockquote]:border-s-4 [&_blockquote]:border-game-tint [&_blockquote]:ps-3 [&_code]:text-sm [&_h2]:mt-3 [&_h2]:text-xl [&_h2]:font-semibold [&_table]:block [&_table]:overflow-x-auto [&_table]:text-sm [&_td]:py-1 [&_td]:pe-3 [&_td]:align-top [&_th]:pe-3 [&_th]:text-start [&_ul]:flex [&_ul]:list-disc [&_ul]:flex-col [&_ul]:gap-2 [&_ul]:ps-5"
                // The links take the game's focus ring. From the Markdown files in resources/markdown, with any HTML in them stripped.
                dangerouslySetInnerHTML={{ __html: content }}
            />
            <LegalLinks
                className="border-t border-game-tint pt-2"
                linkClassName={focusRing}
            />
        </CardPage>
    );
}
