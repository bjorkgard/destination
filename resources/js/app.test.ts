import { expect, it, vi } from 'vite-plus/test';
import AppLayout from '@/layouts/app-layout';
import AuthLayout from '@/layouts/auth-layout';
import SettingsLayout from '@/layouts/settings/layout';

const { app, loadGameParts } = vi.hoisted(() => ({
    loadGameParts: vi.fn<(slugs: string[]) => Promise<void>>(),
    app: {
        resolve: null as
            | null
            | ((name: string, page: unknown) => Promise<unknown>),
        layout: null as null | ((name: string) => unknown),
        defaults: undefined as unknown,
    },
}));

vi.mock('@inertiajs/react', () => ({
    createInertiaApp: async (options: {
        layout: (name: string) => unknown;
        defaults?: unknown;
        resolve: (name: string, page: unknown) => Promise<unknown>;
    }) => {
        app.resolve = options.resolve;
        app.layout = options.layout;
        app.defaults = options.defaults;
    },
    router: { on: () => () => {} },
}));
vi.mock('@laravel/echo-react', () => ({ configureEcho: () => {} }));
vi.mock('@/hooks/use-appearance', () => ({
    initializeTheme: () => {},
    withPageAppearance: (_: unknown, code: unknown) => code,
}));
vi.mock('laravel-vite-plugin/inertia-helpers', () => ({
    resolvePageComponent: async () => 'the page',
}));
vi.mock('@/components/players/game-parts', async (importOriginal) => ({
    ...(await importOriginal<object>()),
    loadGameParts,
}));
vi.mock('@/hooks/use-arrival', () => ({ trackVisits: () => {} }));

// These pages bring no frame of their own: the platform bar and footer come from here.
it('frames the legal pages and the profile with the app layout', async () => {
    await import('./app');

    expect(app.layout?.('legal/show')).toBe(AppLayout);
    expect(app.layout?.('players/show')).toBe(AppLayout);
});

// Added by /gstack-ship coverage audit.
// Value: protects=auth pages get the platform bar around the sheet; fails_when=auth/ returns the sheet alone;
// why_new=the test above covers legal and player pages only; seam=none; no_claim=not that the bar renders
it('frames the pages that let people in with the bar, around the sheet', async () => {
    await import('./app');

    expect(app.layout?.('auth/login')).toEqual([AppLayout, AuthLayout]);
});

it('frames the settings pages with the bar, around the table of topics', async () => {
    await import('./app');

    for (const name of ['profile', 'security', 'appearance']) {
        expect(app.layout?.(`settings/${name}`)).toEqual([
            AppLayout,
            SettingsLayout,
        ]);
    }
});

it('says that something was saved for four seconds', async () => {
    await import('./app');

    expect(app.defaults).toEqual({
        form: { recentlySuccessfulDuration: 4000 },
    });
});

const shown = {
    props: { games: [{ slug: 'one' }, { slug: 'two' }], selected: null },
};

it('holds the profile back until the parts of the games shown are there', async () => {
    await import('./app');
    let arrive = () => {};
    loadGameParts.mockReturnValueOnce(
        new Promise<void>((resolve) => {
            arrive = resolve;
        }),
    );
    let resolved: unknown;

    const page = app.resolve?.('players/show', shown).then((value) => {
        resolved = value;
    });
    await new Promise((resolve) => setTimeout(resolve));

    expect(loadGameParts).toHaveBeenCalledWith(['one', 'two']);
    expect(resolved).toBeUndefined();

    arrive();
    await page;

    expect(resolved).toBe('the page');
});

it('fetches no parts of games for another page', async () => {
    await import('./app');
    loadGameParts.mockClear();

    await app.resolve?.('lobby', shown);

    expect(loadGameParts).not.toHaveBeenCalled();
});
