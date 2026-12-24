import { t } from '@/lib/i18n';
import { login, profile, register } from '@/routes';
import { index as adminUsers } from '@/routes/admin/users';
import { edit } from '@/routes/profile';
import type { User } from '@/types';
import type { PageLink } from './page-links';

/** Shown only below 640 px, where the bar has no room for it. */
const PHONE_ONLY = 'sm:hidden';

/** One row of the player's menu. The breakpoint is a class, so no script measures the screen. */
export type MenuRow = { id: string; className: string } & (
    | { kind: 'header'; handle: string; avatar: string | null }
    | ({ kind: 'link' } & Required<PageLink> & {
              /** Where the prefix match starts, when it is not the link itself. */
              currentOn?: PageLink['href'];
          })
    | { kind: 'language' }
    | { kind: 'separator' }
    | { kind: 'logout' }
);

/** The handle, or the account's name before it chose one. */
export function shownName(user: User): string {
    return user.handle ?? user.name;
}

/** The rows of the menu for the player, or for a guest when there is none. */
export function menuRows(user: User | null, links: PageLink[]): MenuRow[] {
    const language: MenuRow = {
        id: 'language',
        kind: 'language',
        className: PHONE_ONLY,
    };
    const pages = links.map((page) => ({
        ...link(`page:${page.href.url}`, page.label, page.href),
        match: page.match ?? 'exact',
        className: PHONE_ONLY,
    }));

    if (user === null) {
        return [
            link(
                'register',
                t('Create an account to keep your stats'),
                register(),
            ),
            link('login', t('Log in'), login()),
            ...pages,
            language,
        ];
    }

    return [
        {
            id: 'player',
            kind: 'header',
            handle: shownName(user),
            avatar: user.avatar,
            className: '',
        },
        link('profile', t('Your profile'), profile()),
        {
            ...link('settings', t('Settings'), edit()),
            match: 'prefix',
            // Current on every settings page: the section that holds the profile page.
            currentOn: sectionOf(edit.url()),
        },
        ...(user.role === 'admin'
            ? [
                  {
                      ...link('admin', t('Admin'), adminUsers()),
                      match: 'prefix' as const,
                      // Current on every path under /admin.
                      currentOn: sectionOf(adminUsers.url()),
                  },
              ]
            : []),
        ...pages,
        language,
        { id: 'separator', kind: 'separator', className: '' },
        { id: 'logout', kind: 'logout', className: '' },
    ];
}

/** The path above a page, which holds the pages of its section. */
function sectionOf(url: string): PageLink['href'] {
    return { url: url.replace(/\/[^/]+$/, ''), method: 'get' };
}

function link(
    id: string,
    label: string,
    href: PageLink['href'],
): MenuRow & { kind: 'link' } {
    return { id, kind: 'link', label, href, match: 'exact', className: '' };
}
