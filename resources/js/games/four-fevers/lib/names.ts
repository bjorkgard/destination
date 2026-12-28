import { currentLocale, t } from '@/lib/i18n';
import type { City, EventCard, Fever, WorldMap } from '../types';

/** The cities with another name in Swedish. The others have one name in both languages. */
const CITY_NAMES: Record<string, () => string> = {
    'addis-ababa': () => t('Addis Ababa'),
    athens: () => t('Athens'),
    bucharest: () => t('Bucharest'),
    'cape-town': () => t('Cape Town'),
    havana: () => t('Havana'),
    helsinki: () => t('Helsinki'),
    kathmandu: () => t('Kathmandu'),
    muscat: () => t('Muscat'),
    prague: () => t('Prague'),
    tashkent: () => t('Tashkent'),
};

const EVENT_NAMES: Record<EventCard, () => string> = {
    airlift: () => t('Airlift'),
    forecast: () => t('Forecast'),
    'government-grant': () => t('Government Grant'),
    'one-quiet-night': () => t('One Quiet Night'),
    'resilient-population': () => t('Resilient Population'),
};

export function cityName({ id, name }: City): string {
    return CITY_NAMES[id]?.() ?? name;
}

export function isEventCard(card: string): card is EventCard {
    return card in EVENT_NAMES;
}

/** The name of any player card, or of the city with this ID. */
export function cardName(card: string, { cities }: WorldMap): string {
    if (isEventCard(card)) {
        return EVENT_NAMES[card]();
    }

    const city = cities.find(({ id }) => id === card);

    return city === undefined ? t('Epidemic') : cityName(city);
}

export function feverName(fever: Fever): string {
    switch (fever) {
        case 'ember':
            return t('Ember');
        case 'glass':
            return t('Glass');
        case 'moss':
            return t('Moss');
        case 'static':
            return t('Static');
    }
}

/** "Riga, Prague and Athens" in the language of the page. */
export function listed(names: string[]): string {
    // "en" alone is American, with a comma before "and".
    const locale = currentLocale() === 'en' ? 'en-GB' : currentLocale();

    return new Intl.ListFormat(locale).format(names);
}
