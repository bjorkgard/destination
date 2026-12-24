import { afterEach, expect, it } from 'vite-plus/test';
import { setLocaleFrom } from '@/lib/i18n';
import { login, profile, register } from '@/routes';
import { edit } from '@/routes/profile';
import type { User } from '@/types';
import { menuRows } from './menu-rows';
import { isCurrent } from './page-links';
import type { MenuRow } from './menu-rows';

const anna: User = {
    id: 1,
    name: 'Anna Andersson',
    email: 'anna@example.com',
    handle: 'Anna',
    avatar: null,
    profile_is_public: false,
    role: 'player',
    email_verified_at: null,
    created_at: '',
    updated_at: '',
};

afterEach(() => {
    setLocaleFrom({ locale: 'en', translations: { locale: 'en', texts: {} } });
});

function idsAndClasses(rows: MenuRow[]): [string, string][] {
    return rows.map((row) => [row.id, row.className]);
}

function target(rows: MenuRow[], id: string): string | undefined {
    const row = rows.find((each) => each.id === id);

    return row?.kind === 'link' ? row.href.url : undefined;
}

it('gives a player their name, profile, settings, language and log out, in that order', () => {
    expect(idsAndClasses(menuRows(anna, []))).toEqual([
        ['player', ''],
        ['profile', ''],
        ['settings', ''],
        ['language', 'sm:hidden'],
        ['separator', ''],
        ['logout', ''],
    ]);
});

it('shows the avatar and the handle of the player in the first row', () => {
    expect(menuRows({ ...anna, avatar: 'general/die' }, [])[0]).toMatchObject({
        kind: 'header',
        handle: 'Anna',
        avatar: 'general/die',
    });
});

it('puts the page links in the menu below 640 px only, before the language', () => {
    const rows = menuRows(anna, [
        { label: 'Lobby', href: { url: '/lobby', method: 'get' } },
    ]);

    expect(idsAndClasses(rows)).toEqual([
        ['player', ''],
        ['profile', ''],
        ['settings', ''],
        ['page:/lobby', 'sm:hidden'],
        ['language', 'sm:hidden'],
        ['separator', ''],
        ['logout', ''],
    ]);
});

it('gives a guest a way to an account, to log in and the language', () => {
    expect(idsAndClasses(menuRows(null, []))).toEqual([
        ['register', ''],
        ['login', ''],
        ['language', 'sm:hidden'],
    ]);
});

it('gives a guest the page links below 640 px only, before the language', () => {
    const rows = menuRows(null, [
        { label: 'Lobby', href: { url: '/lobby', method: 'get' } },
    ]);

    expect(idsAndClasses(rows)).toEqual([
        ['register', ''],
        ['login', ''],
        ['page:/lobby', 'sm:hidden'],
        ['language', 'sm:hidden'],
    ]);
});

it('names the player by their handle, or by their name before they chose one', () => {
    const [withHandle] = menuRows(anna, []);
    const [withoutHandle] = menuRows({ ...anna, handle: null }, []);

    expect(withHandle).toMatchObject({ kind: 'header', handle: 'Anna' });
    expect(withoutHandle).toMatchObject({
        kind: 'header',
        handle: 'Anna Andersson',
    });
});

it('links each row to its page', () => {
    const player = menuRows(anna, []);
    const guest = menuRows(null, []);

    expect(target(player, 'profile')).toBe(profile.url());
    expect(target(player, 'settings')).toBe(edit.url());
    expect(target(guest, 'register')).toBe(register.url());
    expect(target(guest, 'login')).toBe(login.url());
});

it('marks Settings current on every settings page', () => {
    const settings = menuRows(anna, [])[2];

    expect(settings).toMatchObject({
        id: 'settings',
        match: 'prefix',
        currentOn: { url: '/settings' },
    });
    expect(
        settings.kind === 'link' &&
            isCurrent(
                { href: settings.currentOn!, match: settings.match },
                '/settings/security',
            ),
    ).toBe(true);
});

it('gives an admin, and nobody else, a way to the admin pages at every width', () => {
    const admin: User = { ...anna, role: 'admin' };

    expect(idsAndClasses(menuRows(admin, []))).toEqual([
        ['player', ''],
        ['profile', ''],
        ['settings', ''],
        ['admin', ''],
        ['language', 'sm:hidden'],
        ['separator', ''],
        ['logout', ''],
    ]);
    expect(target(menuRows(admin, []), 'admin')).toBe('/admin/users');
    expect(target(menuRows(anna, []), 'admin')).toBeUndefined();
    expect(target(menuRows(null, []), 'admin')).toBeUndefined();
});

it('marks Admin current on every path under /admin', () => {
    const row = menuRows({ ...anna, role: 'admin' }, []).find(
        ({ id }) => id === 'admin',
    );
    const isHere = (url: string) =>
        row?.kind === 'link' &&
        isCurrent({ href: row.currentOn ?? row.href, match: row.match }, url);

    expect(isHere('/admin/users?search=anna&page=2')).toBe(true);
    expect(isHere('/admin/something-else')).toBe(true);
    expect(isHere('/administration')).toBe(false);
});

it('keeps every way the old sidebar offered, apart from the footer links', () => {
    const ids = menuRows(anna, []).map((row) => row.id);

    expect(ids).toEqual(
        expect.arrayContaining(['profile', 'settings', 'language', 'logout']),
    );
});

it('translates its labels when it is called, not when it is loaded', () => {
    setLocaleFrom({
        locale: 'sv',
        translations: {
            locale: 'sv',
            texts: {
                'Your profile': 'Din profil',
                Settings: 'Inställningar',
                'Create an account to keep your stats':
                    'Skapa ett konto och behåll din statistik',
            },
        },
    });

    expect(
        menuRows(anna, []).flatMap((row) =>
            row.kind === 'link' ? [row.label] : [],
        ),
    ).toEqual(['Din profil', 'Inställningar']);
    expect(menuRows(null, [])[0]).toMatchObject({
        label: 'Skapa ett konto och behåll din statistik',
    });
});
