import { t } from '@/lib/i18n';
import { lobby } from '@/routes';
import type { RouteDefinition } from '@/wayfinder';

/** A page that the bar links to from 640 px, and the menu below it. */
export type PageLink = {
    label: string;
    href: RouteDefinition<'get'>;
    /** Exact by default. A prefix link is also current on every path under its own. */
    match?: 'exact' | 'prefix';
};

/** The pages of the platform, in the bar's order. A function, so the labels are translated when they are shown. */
export function pageLinks(): PageLink[] {
    return [{ label: t('Lobby'), href: lobby() }];
}

/** Whether the link leads to the page at this address, from usePage().url. The query string and a trailing slash do not count. */
export function isCurrent(
    link: Pick<PageLink, 'href' | 'match'>,
    url: string,
): boolean {
    const path = pathOf(url);
    const linkPath = pathOf(link.href.url);

    return (
        path === linkPath ||
        (link.match === 'prefix' &&
            path.startsWith(linkPath === '/' ? '/' : `${linkPath}/`))
    );
}

function pathOf(url: string): string {
    const path = new URL(url, 'http://localhost').pathname;

    return path.length > 1 ? path.replace(/\/+$/, '') : path;
}
