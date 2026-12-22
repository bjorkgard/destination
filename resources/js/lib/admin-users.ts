import { currentLocale, t, tc } from '@/lib/i18n';

/** How many users there are, or how many match the search. */
export function countText(total: number, search: string): string {
    if (search === '') {
        return tc(':count user|:count users', total);
    }

    // The name is shorter than "count", so it is filled in last and a search for ":count" stays as it was typed.
    return total === 0
        ? t('No user matches ":text".', { text: search })
        : tc(':count user matches ":text"|:count users match ":text"', total, {
              text: search,
          });
}

/** The day in Sweden, whatever the time zone of the computer: for a time element, and in the language of the page. */
export function createdDay(createdAt: string): { iso: string; text: string } {
    const date = new Date(createdAt);
    const timeZone = 'Europe/Stockholm';

    return {
        // Sweden writes its dates as ISO 8601 does.
        iso: new Intl.DateTimeFormat('sv-SE', { timeZone }).format(date),
        text: new Intl.DateTimeFormat(
            currentLocale() === 'sv' ? 'sv-SE' : 'en-GB',
            { day: 'numeric', month: 'short', year: 'numeric', timeZone },
        ).format(date),
    };
}
