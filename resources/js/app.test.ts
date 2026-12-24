import { expect, it, vi } from 'vite-plus/test';
import AppLayout from '@/layouts/app-layout';
import AuthLayout from '@/layouts/auth-layout';

const { app } = vi.hoisted(() => ({
    app: { layout: null as null | ((name: string) => unknown) },
}));

vi.mock('@inertiajs/react', () => ({
    createInertiaApp: async (options: {
        layout: (name: string) => unknown;
    }) => {
        app.layout = options.layout;
    },
    router: { on: () => () => {} },
}));
vi.mock('@laravel/echo-react', () => ({ configureEcho: () => {} }));
vi.mock('@/hooks/use-appearance', () => ({
    initializeTheme: () => {},
    withPageAppearance: () => {},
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
