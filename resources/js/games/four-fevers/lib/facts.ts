import { currentLocale, t, tc } from '@/lib/i18n';
import { FEVERS } from '../types';
import type { Fever, Match, Rules, Table, WorldMap } from '../types';
import { waysTo } from './choices';
import { cardName, cityName, feverName, listed } from './names';

/** What lies in a city, one text for each fact. Only the last names people. */
export function cityFacts(
    cityId: string,
    { match, rules }: Table,
): [string, ...string[]] {
    const pieces = match.pieces[cityId] ?? {};
    const fevers = FEVERS.filter((fever) => (pieces[fever] ?? 0) > 0);
    const others = match.seats
        .filter((seat, index) => index !== match.seat && seat.cityId === cityId)
        .map(({ name }) => name);

    return [
        fevers.length === 0
            ? t('No fever here')
            : fevers
                  .map((fever) => `${pieces[fever]} ${feverName(fever)}`)
                  .join(', '),
        ...fevers
            .filter((fever) => pieces[fever] === rules.piecesPerCity)
            .map((fever) =>
                t('One more :fever breaks out', { fever: feverName(fever) }),
            ),
        ...(match.stations.includes(cityId) ? [t('A research station')] : []),
        ...(others.length > 0
            ? [t('Here: :names', { names: listed(others) })]
            : []),
    ];
}

export function linksOf(cityId: string, map: WorldMap): string {
    const names = neighboursOf(cityId, map).map((id) => cardName(id, map));

    return t('Linked to :cities', { cities: listed(inOrder(names)) });
}

/** Where the Quarantine Specialist stands and the cities linked to it, by name (R11.11). None without that role. */
export function protectedCities({ match, map }: Table): string[] {
    const cityId = match.seats.find(
        ({ role }) => role === 'quarantine-specialist',
    )?.cityId;

    return cityId === undefined
        ? []
        : [cityId, ...neighboursOf(cityId, map)].toSorted((a, b) =>
              cardName(a, map).localeCompare(cardName(b, map), currentLocale()),
          );
}

function neighboursOf(cityId: string, { links }: WorldMap): string[] {
    return links.flatMap(({ from, to }) =>
        from === cityId ? [to] : to === cityId ? [from] : [],
    );
}

export type CityGroup = {
    name: string;
    cities: { id: string; name: string }[];
};

/**
 * All cities by what it takes to go there, without the parts that are empty. While something asks for a city, `goals`
 * has the ones that can be chosen, and no others are listed.
 */
export function cityGroups(
    { match, map }: Table,
    goals: Map<string, 'free' | 'card'> | null,
): CityGroup[] {
    const own = match.seats[match.seat].cityId;
    const partOf = (id: string) => {
        if (goals !== null) {
            return goals.get(id) ?? null;
        }

        if (id === own) {
            return 'here';
        }

        const [way] = waysTo(match, id);

        return way === undefined
            ? 'other'
            : way.cost === null && way.options === null
              ? 'free'
              : 'card';
    };
    const cities = map.cities
        .map((city) => ({
            id: city.id,
            name: cityName(city),
            part: partOf(city.id),
        }))
        .toSorted((a, b) => a.name.localeCompare(b.name, currentLocale()));

    return (
        [
            ['here', t('You are here')],
            ['free', t('No card needed')],
            ['card', t('With a card')],
            ['other', t('The others')],
        ] as const
    )
        .map(([part, name]) => ({
            name,
            cities: cities
                .filter((city) => city.part === part)
                .map((city) => ({ id: city.id, name: city.name })),
        }))
        .filter((group) => group.cities.length > 0);
}

/** The pieces of a fever that do not lie on the map. */
export function piecesLeft(
    fever: Fever,
    { pieces }: Match,
    rules: Rules,
): number {
    return (
        rules.piecesPerFever -
        Object.values(pieces).reduce((sum, city) => sum + (city[fever] ?? 0), 0)
    );
}

/** Says it when a fever gets down to its last piece, or to none. */
export function lastPieces(before: Match, after: Match, rules: Rules): string {
    return FEVERS.flatMap((fever) => {
        const left = piecesLeft(fever, after, rules);

        return left <= 1 && left < piecesLeft(fever, before, rules)
            ? [
                  tc(
                      ':fever: :count piece left.|:fever: :count pieces left.',
                      left,
                      { fever: feverName(fever) },
                  ),
              ]
            : [];
    }).join(' ');
}

function inOrder(names: string[]): string[] {
    return names.toSorted((a, b) => a.localeCompare(b, currentLocale()));
}
