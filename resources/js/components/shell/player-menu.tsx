import { Link, usePage } from '@inertiajs/react';
import { Check, ChevronDown, LogOut } from 'lucide-react';
import type { KeyboardEvent, PointerEvent, ReactNode } from 'react';
import { LanguageMenuItem } from '@/components/language-switch';
import { PlayerAvatar } from '@/components/players/avatar';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { t } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import type { User } from '@/types';
import { menuRows, shownName } from './menu-rows';
import type { MenuRow } from './menu-rows';
import { isCurrent } from './page-links';
import type { PageLink } from './page-links';
import { useShellRequests } from './use-shell-requests';
import type { ShellRequests } from './use-shell-requests';

const AVATAR = 'size-8 text-label';

/** The player's menu, or the guest's. A dropdown at every width, opened from the end of the bar. */
export function PlayerMenu({
    user,
    links,
}: {
    user: User | null;
    links: PageLink[];
}) {
    const requests = useShellRequests();
    const { url } = usePage();
    const isBusy = (requests?.pending ?? null) !== null;

    // While a request runs the button keeps its focus, so it is not disabled; it only ignores presses. Tab still leaves.
    const ignoreWhileBusy = (
        event:
            | PointerEvent<HTMLButtonElement>
            | KeyboardEvent<HTMLButtonElement>,
    ) => {
        if (isBusy && !('key' in event && event.key === 'Tab')) {
            event.preventDefault();
        }
    };

    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <button
                    type="button"
                    aria-label={
                        user === null
                            ? undefined
                            : t('Menu for :handle', {
                                  handle: shownName(user),
                              })
                    }
                    aria-disabled={isBusy || undefined}
                    onPointerDown={ignoreWhileBusy}
                    onKeyDown={ignoreWhileBusy}
                    className="inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-sheet px-1.5 text-label text-ink hover:bg-sheet-soft focus-visible:focus-table aria-disabled:cursor-progress data-[state=open]:bg-sheet-soft"
                >
                    {user === null ? (
                        t('Playing as guest')
                    ) : (
                        <>
                            <PlayerAvatar
                                handle={shownName(user)}
                                avatar={user.avatar}
                                className={AVATAR}
                            />
                            <span className="hidden max-w-48 truncate sm:inline">
                                {shownName(user)}
                            </span>
                        </>
                    )}
                    <ChevronDown className="size-4 shrink-0" aria-hidden />
                </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
                align="end"
                collisionPadding={8}
                className="w-72 max-w-[calc(100vw-1rem)] min-w-60"
            >
                {menuRows(user, links).map((row) => (
                    <Row key={row.id} row={row} url={url} requests={requests} />
                ))}
            </DropdownMenuContent>
        </DropdownMenu>
    );
}

function Row({
    row,
    url,
    requests,
}: {
    row: MenuRow;
    url: string;
    requests: ShellRequests | null;
}): ReactNode {
    switch (row.kind) {
        case 'header':
            return (
                <DropdownMenuLabel
                    className={cn('flex items-center gap-3', row.className)}
                >
                    <PlayerAvatar
                        handle={row.handle}
                        avatar={row.avatar}
                        className={AVATAR}
                    />
                    <span className="min-w-0 truncate">{row.handle}</span>
                </DropdownMenuLabel>
            );
        case 'link': {
            const isHere = isCurrent(
                { href: row.currentOn ?? row.href, match: row.match },
                url,
            );

            return (
                <DropdownMenuItem
                    asChild
                    className={cn(isHere && 'bg-sheet-soft', row.className)}
                >
                    <Link
                        href={row.href}
                        aria-current={isHere ? 'page' : undefined}
                    >
                        {row.label}
                        {isHere && (
                            <Check className="ms-auto text-ink" aria-hidden />
                        )}
                    </Link>
                </DropdownMenuItem>
            );
        }
        case 'language':
            return (
                <LanguageMenuItem
                    className={row.className}
                    onSwitch={requests?.switchLanguage}
                />
            );
        case 'separator':
            return <DropdownMenuSeparator className={row.className} />;
        case 'logout':
            return (
                <DropdownMenuItem
                    className={row.className}
                    onSelect={() => requests?.logOut()}
                    data-test="logout-button"
                >
                    <LogOut aria-hidden />
                    {t('Log out')}
                </DropdownMenuItem>
            );
        default:
            return row satisfies never;
    }
}
