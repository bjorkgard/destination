import { afterEach, expect, it } from 'vite-plus/test';
import { countText, createdDay } from './admin-users';
import { setLocaleFrom } from './i18n';

afterEach(() => {
    setLocaleFrom({ locale: 'en', translations: { locale: 'en', texts: {} } });
});

it('counts all users, or those that match the search', () => {
    setLocaleFrom({ locale: 'en' });

    expect(countText(1, '')).toBe('1 user');
    expect(countText(127, '')).toBe('127 users');
    expect(countText(1, 'anna')).toBe('1 user matches "anna"');
    expect(countText(3, 'anna')).toBe('3 users match "anna"');
    expect(countText(0, 'anna')).toBe('No user matches "anna".');
});

it('repeats the search as it was typed, also when it looks like a placeholder', () => {
    setLocaleFrom({ locale: 'en' });

    expect(countText(3, ':count')).toBe('3 users match ":count"');
});

it('gives the day in Sweden, in the language of the page', () => {
    // Half past midnight on 4 December in Stockholm.
    const late = '2026-12-03T23:30:00+00:00';

    setLocaleFrom({ locale: 'en' });
    expect(createdDay(late)).toEqual({ iso: '2026-12-04', text: '4 Dec 2026' });

    setLocaleFrom({ locale: 'sv' });
    expect(createdDay(late)).toEqual({
        iso: '2026-12-04',
        text: '4 dec. 2026',
    });
});
