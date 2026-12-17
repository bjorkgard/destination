import { afterEach, describe, expect, it, vi } from 'vite-plus/test';
import { initializeTheme } from './use-appearance';

/** A browser with nothing stored yet: the cookies and storage it is given are recorded. */
function freshBrowser() {
    const cookies: string[] = [];
    const storage = new Map<string, string>();
    const media = { matches: false, addEventListener: () => {} };

    vi.stubGlobal('window', { matchMedia: () => media });
    vi.stubGlobal('localStorage', {
        getItem: (key: string) => storage.get(key) ?? null,
        setItem: (key: string, value: string) => storage.set(key, value),
    });
    vi.stubGlobal('document', {
        documentElement: { classList: { toggle: () => {} }, style: {} },
        set cookie(value: string) {
            cookies.push(value);
        },
    });

    return { cookies, storage };
}

describe('initializeTheme', () => {
    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it('stores nothing on a first visit, where the appearance is the system one', () => {
        const { cookies, storage } = freshBrowser();

        initializeTheme();

        expect(cookies).toEqual([]);
        expect([...storage.keys()]).toEqual([]);
    });
});
