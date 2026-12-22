import { router } from '@inertiajs/react';
import type { VisitCallbacks } from '@inertiajs/core';
import {
    createContext,
    createElement,
    useContext,
    useEffect,
    useState,
    useSyncExternalStore,
} from 'react';
import type { ReactNode } from 'react';
import { switchTo } from '@/components/language-switch';
import { useMobileNavigation } from '@/hooks/use-mobile-navigation';
import type { Locale } from '@/lib/i18n';
import { logout } from '@/routes';

type ShellRequest = 'logout' | 'language';

type ShellRequestState = {
    /** The request on its way. Until it ends, nothing else is sent. */
    pending: ShellRequest | null;
    /** The request that went wrong, until the next page. */
    failed: ShellRequest | null;
};

export type ShellRequests = ShellRequestState & {
    logOut: () => void;
    switchLanguage: (locale: Locale) => void;
};

/**
 * Log out and the language change, one at a time, for every control of the bar. Kept outside React, so a second press
 * in the same frame already sees the first.
 */
export function createShellRequests(
    cleanup: () => void,
    reload: () => void = () => window.location.reload(),
) {
    let state: ShellRequestState = { pending: null, failed: null };
    const listeners = new Set<() => void>();

    const set = (next: Partial<ShellRequestState>) => {
        state = { ...state, ...next };
        listeners.forEach((listener) => listener());
    };

    const fail = (request: ShellRequest) =>
        set({ pending: null, failed: request });

    // There is no onFinish: a new language answers with a full load, and the page must stay busy until it goes.
    const callbacks = (request: ShellRequest): Partial<VisitCallbacks> => ({
        onHttpException: ({ status }) => {
            // The form token ran out. A new page brings a new one.
            if (status === 419) {
                reload();
            } else {
                fail(request);
            }

            return false;
        },
        onNetworkError: () => {
            fail(request);

            return false;
        },
        onError: () => fail(request),
        onCancel: () => set({ pending: null }),
        // Log out leads to a page of its own, which may keep this layout.
        onSuccess: () => set({ pending: null }),
    });

    const start = (request: ShellRequest): boolean => {
        if (state.pending !== null) {
            return false;
        }

        // A second failure of the same kind is then announced again.
        set({ pending: request, failed: null });

        return true;
    };

    return {
        getState: () => state,
        subscribe: (listener: () => void) => {
            listeners.add(listener);

            return () => {
                listeners.delete(listener);
            };
        },
        logOut: () => {
            if (!start('logout')) {
                return;
            }

            // The kept pages belong to this player, also those in the browser's history, and an open menu may have locked
            // the pointer. The server marks its answer too, but that mark is lost if the answer is.
            cleanup();
            router.clearHistory();
            router.post(logout.url(), {}, callbacks('logout'));
        },
        switchLanguage: (locale: Locale) => {
            if (start('language')) {
                switchTo(locale, callbacks('language'));
            }
        },
        clearFailed: () => set({ failed: null }),
        release: () => set({ pending: null }),
    };
}

export const ShellRequestsContext = createContext<ShellRequests | null>(null);

const nothing = () => {};

/** Shares one set of requests with everything inside it. A preview sends nothing. */
export function ShellRequestsProvider({
    preview = false,
    children,
}: {
    preview?: boolean;
    children: ReactNode;
}) {
    const cleanup = useMobileNavigation();
    const [shell] = useState(() => createShellRequests(cleanup));
    const state = useSyncExternalStore(
        shell.subscribe,
        shell.getState,
        shell.getState,
    );

    useEffect(() => router.on('success', shell.clearFailed), [shell]);

    // Back can restore this page from the browser's cache while a language switch still held it busy.
    useEffect(() => {
        const restored = (event: PageTransitionEvent) => {
            if (event.persisted) {
                shell.release();
            }
        };

        window.addEventListener('pageshow', restored);

        return () => window.removeEventListener('pageshow', restored);
    }, [shell]);

    return createElement(
        ShellRequestsContext,
        {
            value: {
                ...state,
                logOut: preview ? nothing : shell.logOut,
                switchLanguage: preview ? nothing : shell.switchLanguage,
            },
        },
        children,
    );
}

/** The requests of the bar around this component, or null outside one. */
export function useShellRequests(): ShellRequests | null {
    return useContext(ShellRequestsContext);
}
