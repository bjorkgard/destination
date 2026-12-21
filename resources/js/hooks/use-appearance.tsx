import { router } from '@inertiajs/react';
import { useSyncExternalStore } from 'react';

export type ResolvedAppearance = 'light' | 'dark';
export type Appearance = ResolvedAppearance | 'system';

/** A page's own appearance, from HandleInertiaRequests: always evening, evening unless the player chose Light, or none. */
export type PageAppearance = 'dark' | 'dark-unless-light' | null;

export type UseAppearanceReturn = {
    /** The player's own choice. */
    readonly appearance: Appearance;
    /** What is shown, with the page's own appearance counted in. */
    readonly resolvedAppearance: ResolvedAppearance;
    readonly updateAppearance: (mode: Appearance) => void;
};

const listeners = new Set<() => void>();
let currentAppearance: Appearance = 'system';
let pageAppearance: PageAppearance = null;
let latestPage = 0;

const prefersDark = (): boolean => {
    if (typeof window === 'undefined') {
        return false;
    }

    return window.matchMedia('(prefers-color-scheme: dark)').matches;
};

const setCookie = (name: string, value: string, days = 365): void => {
    if (typeof document === 'undefined') {
        return;
    }

    const maxAge = days * 24 * 60 * 60;
    document.cookie = `${name}=${value};path=/;max-age=${maxAge};SameSite=Lax`;
};

const isAppearance = (value: unknown): value is Appearance =>
    value === 'light' || value === 'dark' || value === 'system';

/** The browser's copy wins over the cookie, which can expire alone. The script in app.blade.php reads them the same way. */
const getStoredAppearance = (): Appearance => {
    try {
        const stored = localStorage.getItem('appearance');

        if (isAppearance(stored)) {
            return stored;
        }
    } catch {
        // The browser refuses storage, so the cookie decides.
    }

    const cookie = /(?:^|; )appearance=([^;]*)/.exec(document.cookie)?.[1];

    return isAppearance(cookie) ? cookie : 'system';
};

const storeAppearance = (appearance: Appearance): void => {
    try {
        localStorage.setItem('appearance', appearance);
    } catch {
        // The browser refuses storage, so the cookie alone keeps the choice.
    }

    setCookie('appearance', appearance);
};

/** The one answer to evening or day. app.blade.php gives the same before the first paint. */
const resolveAppearance = (): ResolvedAppearance =>
    pageAppearance === 'dark' ||
    currentAppearance === 'dark' ||
    (currentAppearance === 'system' &&
        (pageAppearance !== null || prefersDark()))
        ? 'dark'
        : 'light';

/** Shows the page in the appearance it has now. */
export function applyTheme(): void {
    if (typeof document === 'undefined') {
        return;
    }

    const resolvedAppearance = resolveAppearance();

    document.documentElement.classList.toggle(
        'dark',
        resolvedAppearance === 'dark',
    );
    document.documentElement.style.colorScheme = resolvedAppearance;
    listeners.forEach((listener) => listener());
}

const subscribe = (callback: () => void) => {
    listeners.add(callback);

    return () => listeners.delete(callback);
};

/**
 * Reads the player's choice and follows the system. The first page applies it, together with its own appearance:
 * until then the script in app.blade.php has the answer.
 */
export function initializeTheme(): void {
    if (typeof window === 'undefined') {
        return;
    }

    // Nothing is stored until the visitor picks an appearance: without it, both sides fall back to the system one.
    currentAppearance = getStoredAppearance();

    window
        .matchMedia('(prefers-color-scheme: dark)')
        .addEventListener('change', applyTheme);

    // A stopped visit never shows its page, so the code it waits for must not bring its appearance.
    // shortcut: a stopped visit that used a prefetched answer fires no finish. Handle it if a page with an appearance of its own is ever prefetched.
    router.on('finish', ({ detail: { visit } }) => {
        if (!visit.async && (visit.cancelled || visit.interrupted)) {
            latestPage++;
        }
    });

    // Carries the page that is really shown, also when steps back and forward load out of order.
    router.on('navigate', ({ detail: { page } }) => {
        showPageAppearance(page.props.pageAppearance);
    });
}

function showPageAppearance(appearance: unknown): void {
    pageAppearance =
        appearance === 'dark' || appearance === 'dark-unless-light'
            ? appearance
            : null;
    applyTheme();
}

/** Waits for the code of a page and applies the page's own appearance, just before Inertia swaps the page in. */
export async function withPageAppearance<T>(
    appearance: unknown,
    code: Promise<T>,
): Promise<T> {
    const page = ++latestPage;
    const loaded = await code;

    // A later visit may have overtaken this one while its code loaded, or it was stopped.
    if (page === latestPage) {
        showPageAppearance(appearance);
    }

    return loaded;
}

export function updateAppearance(mode: Appearance): void {
    currentAppearance = mode;
    storeAppearance(mode);
    applyTheme();
}

export function useAppearance(): UseAppearanceReturn {
    const appearance = useSyncExternalStore<Appearance>(
        subscribe,
        () => currentAppearance,
        () => 'system',
    );
    const resolvedAppearance = useSyncExternalStore<ResolvedAppearance>(
        subscribe,
        resolveAppearance,
        () => 'light',
    );

    return { appearance, resolvedAppearance, updateAppearance } as const;
}
