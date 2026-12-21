import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';

type Browser = {
    stored?: string;
    cookie?: string;
    prefersDark?: boolean;
    refusesStorage?: boolean;
};

const refuse = () => {
    throw new Error('Storage is blocked.');
};

/** A browser that records what is written to it, and the module as a new document loads it. */
async function openBrowser({
    stored,
    cookie,
    prefersDark = false,
    refusesStorage = false,
}: Browser = {}) {
    const cookies: string[] = [];
    const storage = new Map(
        stored === undefined ? [] : [['appearance', stored]],
    );
    const classes = new Set<string>();
    const style = { colorScheme: '' };
    const onSystemChange: (() => void)[] = [];
    const media = {
        matches: prefersDark,
        addEventListener: (_: string, listener: () => void) =>
            onSystemChange.push(listener),
    };
    const entries: { state: unknown; url: string }[] = [];
    let entry = -1;
    const window = Object.assign(new EventTarget(), {
        matchMedia: () => media,
        navigator: { userAgent: '' },
        location: new URL('https://game.test/'),
        requestAnimationFrame: () => 0,
        scrollTo: () => {},
        history: {
            get state() {
                return entries[entry]?.state ?? null;
            },
            pushState(state: unknown, _: string, url: string) {
                entries.splice(++entry, Infinity, { state, url });
                window.location = new URL(url, window.location);
            },
            replaceState(state: unknown, _: string, url: string) {
                entry = Math.max(entry, 0);
                entries[entry] = { state, url };
                window.location = new URL(url, window.location);
            },
            back() {
                const { state, url } = entries[--entry];
                window.location = new URL(url, window.location);
                window.dispatchEvent(
                    Object.assign(new Event('popstate'), { state }),
                );
            },
        },
    });
    const browser = {
        window,
        localStorage: {
            getItem: refusesStorage
                ? refuse
                : (key: string) => storage.get(key) ?? null,
            setItem: refusesStorage
                ? refuse
                : (key: string, value: string) => storage.set(key, value),
        },
        document: Object.defineProperty(
            Object.assign(new EventTarget(), {
                documentElement: {
                    classList: {
                        toggle: (name: string, isOn: boolean) =>
                            isOn ? classes.add(name) : classes.delete(name),
                    },
                    style,
                },
                querySelectorAll: () => [],
            }),
            'cookie',
            {
                get: () =>
                    `sidebar_state=true${cookie ? `; appearance=${cookie}` : ''}`,
                set(value: string) {
                    cookies.push(value);
                },
            },
        ),
    };

    Object.entries(browser).forEach(([name, value]) =>
        vi.stubGlobal(name, value),
    );
    vi.resetModules();

    return {
        ...(await import('./use-appearance')),
        browser,
        cookies,
        storage,
        shown: () => {
            const shown = classes.has('dark') ? 'dark' : 'light';

            expect(style.colorScheme).toBe(shown);

            return shown;
        },
        changeSystem: (isDark: boolean) => {
            media.matches = isDark;
            onSystemChange.forEach((listener) => listener());
        },
    };
}

afterEach(() => {
    vi.unstubAllGlobals();
});

describe('the appearance of a page', () => {
    it('is evening on the landing page with Light stored, and Light again after it', async () => {
        const { initializeTheme, withPageAppearance, shown } =
            await openBrowser({ stored: 'light', cookie: 'light' });

        initializeTheme();
        await withPageAppearance('dark', Promise.resolve());
        expect(shown()).toBe('dark');

        await withPageAppearance('dark-unless-light', Promise.resolve());
        expect(shown()).toBe('light');

        await withPageAppearance(null, Promise.resolve());
        expect(shown()).toBe('light');
    });

    it('stays when the system changes', async () => {
        const { initializeTheme, withPageAppearance, shown, changeSystem } =
            await openBrowser({ prefersDark: true });

        initializeTheme();
        await withPageAppearance('dark', Promise.resolve());
        changeSystem(false);
        expect(shown()).toBe('dark');

        await withPageAppearance(null, Promise.resolve());
        expect(shown()).toBe('light');
        changeSystem(true);
        expect(shown()).toBe('dark');
    });

    it('waits for the code of the page', async () => {
        const { initializeTheme, withPageAppearance, shown } =
            await openBrowser({ stored: 'light' });
        const code = Promise.withResolvers<string>();

        initializeTheme();
        await withPageAppearance(null, Promise.resolve());
        const page = withPageAppearance('dark', code.promise);
        await Promise.resolve();
        expect(shown()).toBe('light');

        code.resolve('the page');
        await expect(page).resolves.toBe('the page');
        expect(shown()).toBe('dark');
    });

    it('is not taken from a page that a later one overtook', async () => {
        const { initializeTheme, withPageAppearance, shown } =
            await openBrowser({ stored: 'light' });
        const slow = Promise.withResolvers<void>();

        initializeTheme();
        const overtaken = withPageAppearance('dark', slow.promise);
        await withPageAppearance(null, Promise.resolve());
        slow.resolve();
        await overtaken;

        expect(shown()).toBe('light');
    });

    it('is never written to the cookie or to storage', async () => {
        const { initializeTheme, withPageAppearance, cookies, storage } =
            await openBrowser();

        initializeTheme();
        await withPageAppearance('dark', Promise.resolve());
        await withPageAppearance('dark-unless-light', Promise.resolve());

        expect(cookies).toEqual([]);
        expect([...storage.keys()]).toEqual([]);
    });
});

type Hold = PromiseWithResolvers<void>;

/** The real router of Inertia with Light stored, on a server and with page code that the test can hold back. */
async function openSite(start: string) {
    const { initializeTheme, withPageAppearance, shown, browser } =
        await openBrowser({ stored: 'light' });
    const { http, router } = await import('@inertiajs/react');
    const appearances: Record<string, unknown> = {
        '/': 'dark',
        '/login': 'dark-unless-light',
        '/register': 'dark-unless-light',
        '/players': null,
    };
    const heldCode = new Map<string, Hold>();
    const heldAnswers = new Map<string, Hold>();
    const hold = (held: Map<string, Hold>, url: string) => {
        const gate = Promise.withResolvers<void>();
        held.set(url, gate);

        return gate;
    };
    const pageAt = (url: string) => ({
        component: url,
        props: { errors: {}, pageAppearance: appearances[url] },
        url,
        version: null,
        flash: {},
    });
    /** Every swap, with the appearance the page came in with. */
    const swaps: string[] = [];

    http.setClient({
        request: async ({ url, headers }) => {
            const { pathname } = new URL(url);
            await heldAnswers.get(pathname)?.promise;
            const page = pageAt(pathname);

            // As the server does, a partial reload leaves out what was not asked for.
            return {
                status: 200,
                headers: { 'x-inertia': 'true' },
                data: JSON.stringify(
                    headers?.['X-Inertia-Partial-Data']
                        ? { ...page, props: { errors: {}, players: 3 } }
                        : page,
                ),
            };
        },
    });

    initializeTheme();
    // The router lives through all the tests, and does not write an entry that equals its last one.
    browser.window.history.replaceState({ page: pageAt(start) }, '', start);
    router.init({
        initialPage: pageAt(start) as never,
        // As in app.tsx.
        resolveComponent: (name, page) =>
            withPageAppearance(
                page?.props.pageAppearance,
                Promise.resolve(heldCode.get(name)?.promise).then(
                    () => name as never,
                ),
            ),
        swapComponent: async ({ component }) => {
            swaps.push(`${String(component)} ${shown()}`);
        },
    });
    await settle();

    return {
        router,
        shown,
        swaps,
        back: () => browser.window.history.back(),
        holdCode: (url: string) => hold(heldCode, url),
        holdAnswer: (url: string) => hold(heldAnswers, url),
    };
}

/** Lets everything that is not held back run to its end. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 5));

describe('the appearance while the player moves between pages', () => {
    it('stays with the page when a visit is cancelled while its code loads', async () => {
        const { router, shown, swaps, holdCode, holdAnswer } =
            await openSite('/login');
        const landing = holdCode('/');

        router.visit('/');
        await settle();
        holdAnswer('/register');
        router.visit('/register');
        await settle();
        landing.resolve();
        await settle();

        expect(swaps).toEqual(['/login light']);
        expect(shown()).toBe('light');
    });

    it('stays with the page when the player stops a visit while its code loads', async () => {
        const { router, shown, holdCode } = await openSite('/login');
        const landing = holdCode('/');

        router.visit('/');
        await settle();
        router.cancelAll();
        landing.resolve();
        await settle();

        expect(shown()).toBe('light');
    });

    it('comes from the last of two visits when the code of the first arrives last', async () => {
        const { router, shown, swaps, holdCode } = await openSite('/login');
        const landing = holdCode('/');

        router.visit('/');
        await settle();
        router.visit('/players');
        await settle();
        landing.resolve();
        await settle();

        expect(swaps).toEqual(['/login light', '/players light']);
        expect(shown()).toBe('light');
    });

    it('is kept by a partial reload', async () => {
        const { router, shown, swaps } = await openSite('/');

        router.reload({ only: ['players'] });
        await settle();

        expect(swaps).toEqual(['/ dark', '/ dark']);
        expect(shown()).toBe('dark');
    });

    it('is set before the page of a visit is swapped in, also when a reload is stopped meanwhile', async () => {
        const { router, swaps, holdCode, holdAnswer } =
            await openSite('/login');
        const landing = holdCode('/');
        holdAnswer('/login');
        let stopReload = () => {};

        router.visit('/');
        router.reload({
            onCancelToken: ({ cancel }) => (stopReload = cancel),
        });
        await settle();
        stopReload();
        landing.resolve();
        await settle();

        expect(swaps).toEqual(['/login light', '/ dark']);
    });

    it('is set before the page is swapped in on the way back', async () => {
        const { router, back, swaps } = await openSite('/');

        router.visit('/players');
        await settle();
        back();
        await settle();

        expect(swaps).toEqual(['/ dark', '/players light', '/ dark']);
    });

    it('follows the page that is shown when two steps back load out of order', async () => {
        const { router, back, shown, swaps, holdCode } =
            await openSite('/players');

        router.visit('/');
        await settle();
        router.visit('/login');
        await settle();
        const landing = holdCode('/');
        back();
        await settle();
        back();
        await settle();
        landing.resolve();
        await settle();

        // Inertia swaps in whatever loads last here, so the page and its appearance must at least agree.
        expect(swaps.at(-1)).toMatch(/^\/ /);
        expect(shown()).toBe('dark');
    });
});

describe("the player's choice", () => {
    it.each<[string, Browser, 'light' | 'dark']>([
        ['an expired cookie and a stored choice', { stored: 'dark' }, 'dark'],
        ['a cookie that differs', { stored: 'light', cookie: 'dark' }, 'light'],
        ['nothing stored', { prefersDark: true }, 'dark'],
        ['a bad stored word', { stored: 'sepia', prefersDark: true }, 'dark'],
        ['storage that refuses', { refusesStorage: true }, 'light'],
        [
            'storage that refuses, and a cookie',
            { refusesStorage: true, cookie: 'dark' },
            'dark',
        ],
        ['a bad cookie', { cookie: 'darkest', prefersDark: false }, 'light'],
    ])('is read with %s', async (_, given, expected) => {
        const { initializeTheme, withPageAppearance, shown } =
            await openBrowser(given);

        initializeTheme();
        await withPageAppearance(null, Promise.resolve());

        expect(shown()).toBe(expected);
    });

    it('is shown and kept in the cookie also when storage refuses', async () => {
        const { initializeTheme, updateAppearance, shown, cookies } =
            await openBrowser({ refusesStorage: true });

        initializeTheme();
        updateAppearance('dark');

        expect(shown()).toBe('dark');
        expect(cookies).toEqual([
            expect.stringMatching(/^appearance=dark;path=\/;/),
        ]);
    });
});

describe('the script in app.blade.php', () => {
    const template = readFileSync('resources/views/app.blade.php', 'utf8');
    const script = /<script>([\s\S]*?)<\/script>/.exec(template)?.[1] ?? '';

    /** The script as the server sends it. */
    const sent = (cookie: string | undefined, page: string | null) =>
        script
            .replace(/\{\{ \$appearance[^}]*\}\}/, cookie ?? 'system')
            .replace(/\{\{ \$pageAppearance[^}]*\}\}/, page ?? '');

    it('gives the same answer as the app, for every page and choice', async () => {
        for (const page of ['dark', 'dark-unless-light', null] as const) {
            for (const stored of [undefined, 'light', 'dark', 'system', 'x']) {
                for (const cookie of [undefined, 'light', 'dark', 'system']) {
                    for (const prefersDark of [true, false]) {
                        for (const refusesStorage of [true, false]) {
                            const given = {
                                stored,
                                cookie,
                                prefersDark,
                                refusesStorage,
                            };
                            const app = await openBrowser(given);
                            app.initializeTheme();
                            await app.withPageAppearance(
                                page,
                                Promise.resolve(),
                            );
                            const first = await openBrowser(given);
                            runInNewContext(sent(cookie, page), first.browser);

                            expect(
                                first.shown(),
                                JSON.stringify({ page, ...given }),
                            ).toBe(app.shown());
                        }
                    }
                }
            }
        }
    });
});
