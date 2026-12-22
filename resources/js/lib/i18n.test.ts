import { beforeEach, describe, expect, it, vi } from 'vite-plus/test';

// The module keeps the texts and the document language, so each test gets a fresh one.
let i18n: typeof import('./i18n');
let currentLocale: typeof i18n.currentLocale;
let pageNeedsReload: typeof i18n.pageNeedsReload;
let setLocaleFrom: typeof i18n.setLocaleFrom;
let t: typeof i18n.t;
let tc: typeof i18n.tc;

beforeEach(async () => {
    vi.resetModules();
    i18n = await import('./i18n');
    ({ currentLocale, pageNeedsReload, setLocaleFrom, t, tc } = i18n);
});

const sent = (locale: 'sv' | 'en', texts: Record<string, string>) => ({
    locale,
    translations: { locale, texts },
});

describe('t', () => {
    it('gives the English key when the language has no text for it', () => {
        expect(t('Your turn')).toBe('Your turn');
    });

    it('gives the text of the language in use, with replacements', () => {
        setLocaleFrom(sent('sv', { ':name is choosing': ':name väljer' }));

        expect(t(':name is choosing', { name: 'Anna' })).toBe('Anna väljer');
        expect(currentLocale()).toBe('sv');
    });

    it('replaces the longer name first', () => {
        expect(t(':count of :countAll', { count: 1, countAll: 5 })).toBe(
            '1 of 5',
        );
    });

    it('shows a value with dollar signs as it is', () => {
        expect(t('No :text here', { text: "a$&b $' $` $$ $1" })).toBe(
            "No a$&b $' $` $$ $1 here",
        );
        expect(tc(':count for :text', 2, { text: '$$' })).toBe('2 for $$');
    });

    it('ignores props without a known language', () => {
        setLocaleFrom({
            locale: 'de',
            translations: { locale: 'sv', texts: { Yes: 'Ja' } },
        });

        expect(t('Yes')).toBe('Yes');
    });
});

describe('tc', () => {
    it.each([
        [1, '1 point'],
        [0, '0 points'],
        [2, '2 points'],
        [-1, '−1 point'],
        [-4, '−4 points'],
    ])('chooses by position for %i', (count, text) => {
        expect(tc(':count point|:count points', count)).toBe(text);
    });

    it.each([
        [1, 'You won.'],
        [2, 'You came 2nd.'],
        [3, 'Third or later.'],
        [5, 'Third or later.'],
    ])('chooses by condition for %i', (count, text) => {
        expect(
            tc('{1} You won.|{2} You came 2nd.|[3,*] Third or later.', count),
        ).toBe(text);
    });

    it('chooses in the language in use', () => {
        setLocaleFrom(
            sent('sv', {
                ':count trip|:count trips': ':count resa|:count resor',
            }),
        );

        expect(tc(':count trip|:count trips', 3)).toBe('3 resor');
    });
});

describe('texts that stay with their language', () => {
    it('uses the texts it holds when the server leaves them out for a language already sent', () => {
        setLocaleFrom(sent('sv', { Yes: 'Ja' }));
        setLocaleFrom(sent('en', {}));
        // Inertia fills the omitted prop in with the page it comes from, which holds English.
        setLocaleFrom({
            locale: 'sv',
            translations: { locale: 'en', texts: {} },
        });

        expect(currentLocale()).toBe('sv');
        expect(t('Yes')).toBe('Ja');

        setLocaleFrom({
            locale: 'en',
            translations: { locale: 'sv', texts: { Yes: 'Ja' } },
        });

        expect(t('Yes')).toBe('Yes');
    });
});

describe('pageNeedsReload', () => {
    it('is false until a first page has set the language of the document', () => {
        expect(pageNeedsReload({ locale: 'sv' })).toBe(false);
    });

    it('is false for a page in the language of the document', () => {
        setLocaleFrom(sent('sv', {}));

        expect(pageNeedsReload({ locale: 'sv' })).toBe(false);
    });

    it('is true for a restored page in another language, even after the store followed it', () => {
        setLocaleFrom(sent('sv', {}));
        setLocaleFrom(sent('en', {}));

        expect(pageNeedsReload({ locale: 'en' })).toBe(true);
    });

    it('ignores a page without a known language', () => {
        setLocaleFrom(sent('sv', {}));

        expect(pageNeedsReload({ locale: 'de' })).toBe(false);
        expect(pageNeedsReload({})).toBe(false);
    });
});
