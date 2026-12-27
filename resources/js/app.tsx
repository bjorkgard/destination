import { createInertiaApp, router } from '@inertiajs/react';
import type { ResolvedComponent } from '@inertiajs/react';
import { configureEcho } from '@laravel/echo-react';
import { resolvePageComponent } from 'laravel-vite-plugin/inertia-helpers';
import { loadGameParts, shownSlugs } from '@/components/players/game-parts';
import { Toaster } from '@/components/ui/sonner';
import { TooltipProvider } from '@/components/ui/tooltip';
import { initializeTheme, withPageAppearance } from '@/hooks/use-appearance';
import { trackVisits } from '@/hooks/use-arrival';
import AppLayout from '@/layouts/app-layout';
import AuthLayout from '@/layouts/auth-layout';
import SettingsLayout from '@/layouts/settings/layout';
import { pageNeedsReload, setLocaleFrom } from '@/lib/i18n';
import type { ProfileProps } from '@/types/profile';

const appName = import.meta.env.VITE_APP_NAME || 'Game Room';

// The address and the key come from VITE_REVERB_*. It connects when a page first listens.
configureEcho({ broadcaster: 'reverb' });

trackVisits();

// Texts are looked up outside React too, so the language is kept with them. Logging in can change it.
// A same-address answer fires no navigate, so a language change is caught here too. Load the answer's address, not the old one.
router.on('beforeUpdate', (event) => {
    if (pageNeedsReload(event.detail.page.props)) {
        window.location.assign(event.detail.page.url);

        return;
    }

    setLocaleFrom(event.detail.page.props);
});

// Fires for visits and history restores alike. A page in another language than this document needs a full load.
router.on('navigate', (event) => {
    if (pageNeedsReload(event.detail.page.props)) {
        window.location.reload();
    }
});

// Before the first page is resolved, which shows it with the player's choice.
initializeTheme();

/** The profile waits for the games' parts too, because one that came later would make the page jump. */
async function withGameParts<T>(
    props: ProfileProps,
    code: Promise<T>,
): Promise<T> {
    const [page] = await Promise.all([code, loadGameParts(shownSlugs(props))]);

    return page;
}

void createInertiaApp({
    title: (title) => (title ? `${title} - ${appName}` : appName),
    // Platform pages are named by their path under pages/, game pages by theirs under games/.
    // Runs for the first page, for visits and for history restores alike.
    resolve: (name, page) => {
        const code = resolvePageComponent(
            [`./pages/${name}.tsx`, `./games/${name}.tsx`],
            import.meta.glob<ResolvedComponent>(
                ['./pages/**/*.tsx', './games/*/pages/**/*.tsx'],
                { import: 'default' },
            ),
        );

        return withPageAppearance(
            page?.props.pageAppearance,
            name === 'players/show' && page !== undefined
                ? withGameParts(page.props as unknown as ProfileProps, code)
                : code,
        );
    },
    layout: (name) => {
        switch (true) {
            case name === 'site-password':
            // A game page, <slug>/pages/..., brings its own layout; resources/views/app.blade.php matches the same shape.
            case /^[a-z0-9-]+\/pages\//.test(name):
            case name.startsWith('dev/'):
                return null;
            case name.startsWith('auth/'):
                return [AppLayout, AuthLayout];
            case name.startsWith('settings/'):
                return [AppLayout, SettingsLayout];
            default:
                return AppLayout;
        }
    },
    // How long "Saved." stands beside the button.
    defaults: { form: { recentlySuccessfulDuration: 4000 } },
    strictMode: true,
    withApp(app, { page }) {
        setLocaleFrom(page.props);

        return (
            <TooltipProvider delayDuration={0}>
                {app}
                <Toaster />
            </TooltipProvider>
        );
    },
    progress: {
        color: '#4B5563',
    },
});
