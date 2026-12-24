import { Link, usePage } from '@inertiajs/react';
import type { ReactNode } from 'react';
import AppLogoIcon from '@/components/app-logo-icon';
import { LanguageSwitch } from '@/components/language-switch';
import { t } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { home, login } from '@/routes';
import type { User } from '@/types';
import { isCurrent } from './page-links';
import type { PageLink } from './page-links';
import { PlayerMenu } from './player-menu';
import { ShellRequestsProvider, useShellRequests } from './use-shell-requests';

/** The side edges that the bar, a page's sheet and the footer share: 24 px on a phone, 40 px from 640 px, 64rem inside. */
export const SHELL_COLUMN = 'mx-auto w-full max-w-[69rem] px-6 sm:px-10';

/**
 * The Game Room bar on the room: the logo, the page links, the language and the player's menu. What it holds shares
 * the bar's requests, so the frame passes the page in. A preview sends nothing.
 */
export function PlatformBar({
    user,
    links,
    preview = false,
    children,
}: {
    user: User | null;
    links: PageLink[];
    preview?: boolean;
    children?: ReactNode;
}) {
    return (
        <ShellRequestsProvider preview={preview}>
            <Bar user={user} links={links} />
            {children}
        </ShellRequestsProvider>
    );
}

function Bar({ user, links }: { user: User | null; links: PageLink[] }) {
    const { url } = usePage();
    const requests = useShellRequests();
    const isBusy = (requests?.pending ?? null) !== null;

    return (
        // resources/views/landing.blade.php keeps the room of this bar with an unseen copy of its words. Change it with this.
        <header className="bg-room text-ink">
            <div
                className={cn(
                    SHELL_COLUMN,
                    'flex min-h-14 flex-wrap items-center gap-x-2 sm:min-h-16 sm:gap-x-4',
                )}
            >
                {/* With large text the controls drop to their own line, and the wordmark breaks only between words. */}
                <Link
                    href={home()}
                    className="rounded-sheet text-ink focus-visible:focus-table"
                >
                    <BarName />
                </Link>
                <div className="ms-auto flex flex-wrap items-center justify-end gap-2 self-stretch">
                    {links.length > 0 && (
                        <nav
                            aria-label={t('Pages')}
                            className="hidden self-stretch sm:flex"
                        >
                            <ul className="flex flex-wrap items-end justify-end gap-1">
                                {links.map((link) => (
                                    <li key={link.href.url} className="flex">
                                        <PageTab link={link} url={url} />
                                    </li>
                                ))}
                            </ul>
                        </nav>
                    )}
                    <LanguageSwitch
                        className="hidden text-label sm:inline-flex"
                        busy={isBusy}
                        onSwitch={requests?.switchLanguage}
                    />
                    {user === null && (
                        <Link
                            href={login()}
                            className="hidden min-h-11 items-center rounded-sheet px-2 text-label underline-offset-4 hover:underline focus-visible:focus-table sm:inline-flex"
                        >
                            {t('Log in')}
                        </Link>
                    )}
                    <PlayerMenu user={user} links={links} />
                </div>
            </div>
            <ShellStatus />
        </header>
    );
}

/** The logo with the name of the place. */
export function BarName() {
    const { name } = usePage().props;

    return (
        <span className="flex items-center gap-2 py-2 text-heading">
            <AppLogoIcon aria-hidden="true" className="size-7 shrink-0" />
            {name}
        </span>
    );
}

/** The current page is a white enamel plate, as a tab joined to the bar's lower edge. Its line edge shows in day and evening. */
function PageTab({ link, url }: { link: PageLink; url: string }) {
    const isHere = isCurrent(link, url);

    return (
        <Link
            href={link.href}
            aria-current={isHere ? 'page' : undefined}
            className={cn(
                'inline-flex min-h-11 items-center rounded-t-enamel border border-b-0 px-3 text-label focus-visible:focus-table',
                isHere
                    ? 'border-line bg-enamel-white text-key'
                    : 'border-transparent text-ink underline-offset-4 hover:underline',
            )}
        >
            {link.label}
        </Link>
    );
}

/** Says when log out or the language failed, since the menu has closed by then. Always in the page, so it is announced. */
export function ShellStatus() {
    const failed = useShellRequests()?.failed ?? null;

    return (
        <p
            role="status"
            className={cn(
                SHELL_COLUMN,
                'text-end text-small text-ink not-empty:pb-2',
            )}
        >
            {failed === 'logout' && t("Couldn't log out. Try again.")}
            {failed === 'language' && t("Couldn't change language. Try again.")}
        </p>
    );
}
