import { expect, it, vi } from 'vite-plus/test';
import AppLayout from '@/layouts/app-layout';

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

// The legal pages bring no frame of their own: the platform bar and footer come from here.
it('frames the legal pages with the app layout, and leaves player pages bare', async () => {
    await import('./app');

    expect(app.layout?.('legal/show')).toBe(AppLayout);
    expect(app.layout?.('players/show')).toBeNull();
});
