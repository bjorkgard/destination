import { Link } from '@inertiajs/react';
import { Menu } from 'lucide-react';
import { useId } from 'react';
import { LanguageMenuItem } from '@/components/language-switch';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuGroup,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { t } from '@/lib/i18n';
import { lobby } from '@/routes';
import { create } from '@/routes/destination-goteborg/play';
import { create as createRoom } from '@/routes/destination-goteborg/rooms';
import type { GameData } from '@/types/game';
import { useGuideHref } from './guide-links';

export const TABLE_MENU_ID = 'table-menu';

/** Where a new game starts: with friends, or against bots. */
export function newGameHref(isRoom: boolean) {
    return isRoom ? createRoom() : create();
}

/** The menu button at the end of the status line, with what is not needed every turn. */
export function TableMenu({
    game: { isRoom, results },
    isGuide = false,
    onOpen,
}: {
    game: GameData;
    /** The guide's card has the way out, and there is no address to come back to. */
    isGuide?: boolean;
    onOpen: (sheet: 'log' | 'leave') => void;
}) {
    const guideHref = useGuideHref();
    const addressId = useId();

    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <button
                    type="button"
                    id={TABLE_MENU_ID}
                    aria-label={t('Menu')}
                    // On a phone on its side it lies on the wood, away from the status line.
                    className="grid size-11 cursor-pointer place-items-center rounded-sheet border border-transparent text-ink outline-none [--focus-gap:var(--color-sheet)] hover:bg-sheet-soft focus-visible:focus-table data-[state=open]:bg-sheet-soft table-side:bg-sheet table-side:shadow-rest table-side:hover:bg-sheet-soft table-side:dark:border-line"
                >
                    <Menu className="size-6" aria-hidden />
                </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
                align="end"
                collisionPadding={8}
                className="w-72 max-w-[calc(100vw-1rem)]"
            >
                <DropdownMenuItem onSelect={() => onOpen('log')}>
                    {t('Since your last move')}
                </DropdownMenuItem>
                {!isGuide && (
                    <>
                        <DropdownMenuItem asChild>
                            <Link href={guideHref}>{t('How to play')}</Link>
                        </DropdownMenuItem>
                        <DropdownMenuGroup>
                            <DropdownMenuLabel className="pb-0 text-small text-ink-soft">
                                {t('Language')}
                            </DropdownMenuLabel>
                            <LanguageMenuItem />
                        </DropdownMenuGroup>
                        {results !== null && (
                            <DropdownMenuItem asChild>
                                <Link href={lobby()}>{t('Lobby')}</Link>
                            </DropdownMenuItem>
                        )}
                        {isRoom && results === null ? (
                            <DropdownMenuItem
                                variant="destructive"
                                onSelect={() => onOpen('leave')}
                            >
                                {t('Leave game')}
                            </DropdownMenuItem>
                        ) : (
                            <DropdownMenuItem
                                asChild
                                aria-describedby={
                                    isRoom ? undefined : addressId
                                }
                            >
                                <Link href={newGameHref(isRoom)}>
                                    {t('New game')}
                                </Link>
                            </DropdownMenuItem>
                        )}
                        {!isRoom && (
                            <p
                                id={addressId}
                                className="px-3 pb-2 text-small text-ink-soft"
                            >
                                {t('This game stays at its current address.')}
                            </p>
                        )}
                    </>
                )}
            </DropdownMenuContent>
        </DropdownMenu>
    );
}
