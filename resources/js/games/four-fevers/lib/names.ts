import { currentLocale, t } from '@/lib/i18n';
import type {
    City,
    Difficulty,
    EventCard,
    Fever,
    Match,
    Role,
    WorldMap,
} from '../types';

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

/** What each event does, in one sentence. */
const EVENT_TEXTS: Record<EventCard, () => string> = {
    airlift: () => t('Move any pawn to any city.'),
    forecast: () => t('See the next infection cards and put them in order.'),
    'government-grant': () => t('Place a station anywhere, without a card.'),
    'one-quiet-night': () => t('The next spread of the fevers is skipped.'),
    'resilient-population': () =>
        t('Take a used infection card out of the match.'),
};

const ROLE_NAMES: Record<Role, () => string> = {
    'contingency-planner': () => t('Contingency Planner'),
    dispatcher: () => t('Dispatcher'),
    medic: () => t('Medic'),
    'operations-expert': () => t('Operations Expert'),
    'quarantine-specialist': () => t('Quarantine Specialist'),
    researcher: () => t('Researcher'),
    scientist: () => t('Scientist'),
};

/** One word for a seat on a phone. */
const SHORT_ROLE_NAMES: Record<Role, () => string> = {
    ...ROLE_NAMES,
    'contingency-planner': () => t('Planner'),
    'operations-expert': () => t('Operations'),
    'quarantine-specialist': () => t('Quarantine'),
    // Its full name in Swedish has 13 letters.
    scientist: () => t('Science'),
};

const DIFFICULTY_NAMES: Record<Difficulty, () => string> = {
    introductory: () => t('Introductory'),
    standard: () => t('Standard'),
    heroic: () => t('Heroic'),
};

export function difficultyName(difficulty: Difficulty): string {
    return DIFFICULTY_NAMES[difficulty]();
}

export function cityName({ id, name }: City): string {
    return CITY_NAMES[id]?.() ?? name;
}

export function isEventCard(card: string): card is EventCard {
    return card in EVENT_NAMES;
}

export function eventText(event: EventCard): string {
    return EVENT_TEXTS[event]();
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

export function roleName(role: Role): string {
    return ROLE_NAMES[role]();
}

export function shortRoleName(role: Role): string {
    return SHORT_ROLE_NAMES[role]();
}

/** The fever of a city card in this match. Null for an event. */
export function feverOf(
    card: string,
    { fevers }: Pick<Match, 'fevers'>,
    { cities }: WorldMap,
): Fever | null {
    const city = cities.find(({ id }) => id === card);

    return city === undefined ? null : fevers[city.region];
}

/** "Riga, Prague and Athens" in the language of the page. */
export function listed(names: string[]): string {
    // "en" alone is American, with a comma before "and".
    const locale = currentLocale() === 'en' ? 'en-GB' : currentLocale();

    return new Intl.ListFormat(locale).format(names);
}
