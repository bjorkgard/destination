import { Link, usePage } from '@inertiajs/react';
import { Check, ChevronDown } from 'lucide-react';
import { isViewHeadingFocused } from '@/components/players/view-heading';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { t } from '@/lib/i18n';
import { gameAddress } from '@/lib/profile';
import { cn } from '@/lib/utils';
import type { PlayedGame, ProfileProps } from '@/types/profile';

/** Chooses between all games and one of them. Each choice is a link, so it can be opened in a tab or shared. */
export function GameMenu({
    games,
    selected,
}: {
    /** Latest played first. */
    games: PlayedGame[];
    selected: ProfileProps['selected'];
}) {
    const { url } = usePage();
    const choices = [{ slug: null, name: t('All games') }, ...games];

    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <button
                    type="button"
                    className="-mx-3 inline-flex min-h-12 max-w-[calc(100%+1.5rem)] items-center gap-2 rounded-sheet px-3 py-2 text-start text-label text-ink outline-none hover:bg-sheet-soft focus-visible:focus-table data-[state=open]:bg-sheet-soft"
                >
                    <span className="min-w-0 wrap-anywhere">
                        {t('Games: :game', {
                            game: selected?.name ?? t('All games'),
                        })}
                    </span>
                    <ChevronDown className="size-4 shrink-0" aria-hidden />
                </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
                align="start"
                collisionPadding={8}
                className="w-72 max-w-[calc(100vw-1rem)]"
                onCloseAutoFocus={(event) => {
                    // A fast answer gives the focus to the new heading before the menu has faded out.
                    if (isViewHeadingFocused()) {
                        event.preventDefault();
                    }
                }}
            >
                {choices.map(({ slug, name }) => {
                    const isHere = slug === (selected?.slug ?? null);

                    return (
                        <DropdownMenuItem
                            key={slug}
                            asChild
                            className={cn(isHere && 'bg-sheet-soft')}
                        >
                            <Link
                                href={gameAddress(url, slug)}
                                preserveState
                                preserveScroll
                                aria-current={isHere ? 'page' : undefined}
                            >
                                <span className="min-w-0 wrap-anywhere">
                                    {name}
                                </span>
                                {isHere && (
                                    <Check
                                        className="ms-auto text-ink"
                                        aria-hidden
                                    />
                                )}
                            </Link>
                        </DropdownMenuItem>
                    );
                })}
            </DropdownMenuContent>
        </DropdownMenu>
    );
}
