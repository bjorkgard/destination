import { t, tc } from '@/lib/i18n';
import type { EventData, EventType, MatchEvent, Table, Why } from '../types';
import { cardName, feverName, listed } from './names';
import { carrierOf } from './trips';

type Teller<Type extends EventType> = (
    data: EventData[Type],
    table: Table,
    /** What happened right after it. */
    next: MatchEvent | undefined,
) => string;

const TELLERS: { [Type in EventType]: Teller<Type> } = {
    game_started: ({ startingSeat, infected }, { match, map }) => {
        const cities = cityList(
            infected.map(({ cityId }) => cityId),
            map,
        );

        return startingSeat === match.seat
            ? t('You start. The fevers begin in :cities.', { cities })
            : t(':name starts. The fevers begin in :cities.', {
                  name: match.seats[startingSeat].name,
                  cities,
              });
    },
    pawn_moved: ({ seat, to, card, ...way }, table) =>
        withCost(
            withVehicle(
                t(':name moved to :city', {
                    name: nameOf(seat, table),
                    city: cardName(to, table.map),
                }),
                way,
            ),
            card,
            table,
        ),
    pawn_moved_by_other: ({ seat, movedBy, to, card, ...way }, table) => {
        const name = nameOf(movedBy, table);
        const city = cardName(to, table.map);

        return withCost(
            withVehicle(
                seat === table.match.seat
                    ? t(':name moved you to :city', { name, city })
                    : t(':name moved :other to :city', {
                          name,
                          other: nameOf(seat, table),
                          city,
                      }),
                way,
            ),
            card,
            table,
        );
    },
    station_built: ({ cityId, movedFrom, card }, table) => {
        const city = cardName(cityId, table.map);

        return withCost(
            movedFrom === null
                ? t('A station in :city', { city })
                : t('The station in :from moved to :city', {
                      from: cardName(movedFrom, table.map),
                      city,
                  }),
            card,
            table,
        );
    },
    fever_treated: ({ seat, cityId, fever, pieces }, table) =>
        t(':name treated :fever in :city and took away :count', {
            name: nameOf(seat, table),
            fever: feverName(fever),
            city: cardName(cityId, table.map),
            count: pieces,
        }),
    medic_cleared: ({ cityId, fever }, { map }) =>
        t('The Medic cleared :fever in :city', {
            fever: feverName(fever),
            city: cardName(cityId, map),
        }),
    share_asked: ({ seat, askedSeat, card, giver }, table) => {
        const name = nameOf(seat, table);
        const city = cardName(card, table.map);

        if (askedSeat !== table.match.seat) {
            return t(':name asked :other about the :city card', {
                name,
                other: nameOf(askedSeat, table),
                city,
            });
        }

        return giver === seat
            ? t(':name wants to give you the :city card', { name, city })
            : t(':name asks for your :city card', { name, city });
    },
    share_refused: refused,
    card_shared: ({ card, giver, receiver }, table) => {
        const name = nameOf(giver, table);
        const city = cardName(card, table.map);

        return receiver === table.match.seat
            ? t(':name gave you :city', { name, city })
            : t(':name gave :other :city', {
                  name,
                  other: nameOf(receiver, table),
                  city,
              });
    },
    move_asked: ({ seat, askedSeat, cityId }, table) => {
        const name = nameOf(seat, table);
        const city = cardName(cityId, table.map);

        return askedSeat === table.match.seat
            ? t(':name wants to move your pawn to :city', { name, city })
            : t(':name asked to move :other to :city', {
                  name,
                  other: nameOf(askedSeat, table),
                  city,
              });
    },
    move_refused: refused,
    cure_found: ({ fever }) =>
        t(':fever is cured', { fever: feverName(fever) }),
    fever_eradicated: ({ fever }) =>
        t(':fever is eradicated', { fever: feverName(fever) }),
    event_stored: ({ seat, event }, table) =>
        t(':name put :event on the role card', {
            name: nameOf(seat, table),
            event: cardName(event, table.map),
        }),
    event_played: ({ seat, event, leftMatch }, table) =>
        sentencesOf(
            t(':name played :event', {
                name: nameOf(seat, table),
                event: cardName(event, table.map),
            }),
            leftMatch && t('The card leaves the match.'),
        ),
    forecast_shown: ({ cards }, { map }) =>
        t('The next infection cards are :cities', {
            cities: cityList(cards, map),
        }),
    forecast_ordered: ({ seat, cards }, table) =>
        t(':name laid back the infection cards: :cities', {
            name: nameOf(seat, table),
            cities: cityList(cards, table.map),
        }),
    infection_card_removed: ({ seat, cityId }, table) =>
        t(':name took the infection card :city out of the match', {
            name: nameOf(seat, table),
            city: cardName(cityId, table.map),
        }),
    passed: ({ seat, actionsLeft }, table) =>
        tc(
            ':name stopped with :count action left|:name stopped with :count actions left',
            actionsLeft,
            { name: nameOf(seat, table) },
        ),
    action_taken_back: ({ seat }, table) =>
        seat === table.match.seat
            ? t('You took back your last action')
            : t(':name took back the last action', {
                  name: nameOf(seat, table),
              }),
    cards_drawn: ({ seat, cards }, table) =>
        t(':name drew :cards', {
            name: nameOf(seat, table),
            cards: cityList(cards, table.map),
        }),
    card_discarded: ({ seat, card }, table) =>
        t(':name discarded :card', {
            name: nameOf(seat, table),
            card: cardName(card, table.map),
        }),
    rate_increased: ({ rate }) => t('The infection rate is :rate', { rate }),
    infection_shuffled: ({ cards }) =>
        tc(
            ':count card was put back on top|:count cards were put back on top',
            cards,
        ),
    spread_started: ({ cards }) =>
        t('The fevers spread to :count cities', { count: cards }),
    spread_skipped: () => t('No spread'),
    city_infected: (data, { map }, next) =>
        sentencesOf(
            data.epidemic &&
                t('The epidemic hit :city', {
                    city: cardName(data.cityId, map),
                }),
            infection(data, map, next),
        ),
    outbreak: (
        { cityId, number, infected, waiting, ...rest },
        { map, rules },
    ) => {
        const city = cardName(cityId, map);

        return sentencesOf(
            t('Outbreak :number of :total in :city', {
                number,
                total: rules.outbreaks,
                city,
            }),
            infected.length > 0 &&
                t(':city spread to :cities', {
                    city,
                    cities: cityList(infected, map),
                }),
            // Not that they break out, since the match can end first.
            waiting.length > 0 &&
                t('Already full: :cities', { cities: cityList(waiting, map) }),
            rest.protected.length > 0 &&
                t('Protected: :cities', {
                    cities: cityList(rest.protected, map),
                }),
        );
    },
    turn_started: ({ seat }, table) =>
        seat === table.match.seat
            ? t('Your turn')
            : t(":name's turn", { name: nameOf(seat, table) }),
    match_won: ({ seat }, table) =>
        seat === table.match.seat
            ? t('All four cures were found, the last by you.')
            : t('All four cures were found, the last by :name.', {
                  name: nameOf(seat, table),
              }),
    match_lost: (data, table) => {
        const { title, reason } = lossText(data, table);

        return sentencesOf(title, reason);
    },
};

/**
 * What happened, one text for each event, in order, with the reason of a bot. The names are those of the match now. An
 * event that this page does not know, as after a deploy, is left out.
 */
export function tell(
    events: MatchEvent[],
    table: Table,
): { sequence: number; text: string }[] {
    return events.flatMap((event, index) =>
        isKnown(event)
            ? [
                  {
                      sequence: event.sequence,
                      text: sentencesOf(
                          textOf(event, table, events[index + 1]),
                          reasonText(event.data.why, table),
                      ),
                  },
              ]
            : [],
    );
}

/** The last event alone, with the reason of what it belongs to: a bot's move can make several events. */
export function tellLast(
    events: MatchEvent[],
    table: Table,
): string | undefined {
    const last = events.findLastIndex(isKnown);

    if (last === -1) {
        return undefined;
    }

    let first = last;

    while (first > 0 && isFollowUp(events[first], events[first - 1])) {
        first--;
    }

    return sentencesOf(
        textOf(events[last], table, events[last + 1]),
        reasonText(events[first].data.why, table),
    );
}

/** The last question to a teammate. A page that was loaded after it does not know what was asked. */
export function lastAsked(events: MatchEvent[]): MatchEvent | undefined {
    return events.findLast(
        ({ type }) => type === 'share_asked' || type === 'move_asked',
    );
}

/** Why a bot did it. False without a reason, or with one of a kind that this page does not know, as after a deploy. */
export function reasonText(why: Why | undefined, table: Table): string | false {
    switch (why?.kind) {
        case 'danger':
            return why.cityId === undefined
                ? t('To slow the fevers down.')
                : t('To help :city.', {
                      city: cardName(why.cityId, table.map),
                  });
        case 'cure':
            return t('To cure :fever.', { fever: feverName(why.fever) });
        case 'spare':
            return t('The team needs that card least.');
        case 'event':
            return t('To save the event for later.');
        case 'nothing-better':
            return t('Nothing else would help now.');
        default:
            return false;
    }
}

/** All of it as whole sentences, for one message to screen readers. */
export function tellAsOne(events: MatchEvent[], table: Table): string {
    return tell(events, table)
        .map(({ text }) => (text.endsWith('.') ? text : `${text}.`))
        .join(' ');
}

/** Why the team lost, for the slip and the result. */
export function lossText(
    data: EventData['match_lost'],
    table: Table,
): { title: string; reason: string } {
    switch (data.reason) {
        case 'outbreaks':
            return {
                title: t('The 8th outbreak, and the team has lost'),
                reason: t('It happened in :city.', {
                    city: cardName(data.cityId, table.map),
                }),
            };
        case 'pieces':
            return {
                title: t(':fever has run out, and the team has lost', {
                    fever: feverName(data.fever),
                }),
                reason: tc(
                    ':city needed :count more piece. All 24 are on the map.|:city needed :count more pieces. All 24 are on the map.',
                    data.missing,
                    { city: cardName(data.cityId, table.map) },
                ),
            };
        case 'player-cards':
            return {
                title: t('The cards have run out, and the team has lost'),
                reason: tc(
                    ':name needed 2 cards, and :count was left.|:name needed 2 cards, and :count were left.',
                    data.cardsLeft,
                    { name: nameOf(data.seat, table) },
                ),
            };
    }
}

/** The same from what has happened. Null when the match is not lost, or the list does not reach back to it. */
export function lossOf(
    events: MatchEvent[],
    table: Table,
): { title: string; reason: string } | null {
    const loss = events.findLast((event) => event.type === 'match_lost');

    return loss?.type === 'match_lost' ? lossText(loss.data, table) : null;
}

function isKnown({ type }: MatchEvent): boolean {
    return Object.hasOwn(TELLERS, type);
}

/** Whether an event is a part of what the one before it began, a yes and the order of a Forecast included. */
function isFollowUp(event: MatchEvent, before: MatchEvent): boolean {
    switch (event.type) {
        case 'medic_cleared':
        case 'fever_eradicated':
        case 'card_shared':
        // The pawn of another only moves after a yes.
        case 'pawn_moved_by_other':
        case 'infection_card_removed':
        case 'forecast_shown':
        case 'forecast_ordered':
            return true;
        case 'pawn_moved':
            return event.data.kind === 'airlift';
        case 'event_played':
            return before.type === 'move_asked';
        case 'station_built':
            return (
                before.type === 'event_played' &&
                before.data.event === 'government-grant'
            );
        default:
            return false;
    }
}

function textOf<Type extends EventType>(
    { type, data }: { type: Type; data: EventData[Type] },
    table: Table,
    next: MatchEvent | undefined,
): string {
    return TELLERS[type](data, table, next);
}

/** No piece is placed in a protected or a full city, or when the fever is eradicated or has run out. */
function infection(
    { cityId, fever, pieces, isProtected }: EventData['city_infected'],
    map: Table['map'],
    next: MatchEvent | undefined,
): string {
    const texts = { city: cardName(cityId, map), fever: feverName(fever) };

    if (isProtected) {
        return t(':city is protected', texts);
    }

    if (pieces > 0) {
        return t(':city got :count :fever', { ...texts, count: pieces });
    }

    switch (next?.type) {
        case 'outbreak':
            return t(':fever hit :city, which was full', texts);
        case 'match_lost':
            return t(':fever hit :city, but no piece was left', texts);
        default:
            return t(':city: :fever is gone', texts);
    }
}

function refused({ seat }: { seat: number }, table: Table): string {
    return t(':name said no. Nothing was used.', { name: nameOf(seat, table) });
}

/** The same vehicle as on the map. A step over land says nothing more. */
function withVehicle(
    trip: string,
    way: Parameters<typeof carrierOf>[0],
): string {
    switch (carrierOf(way)) {
        case 'plane':
            return t(':trip by plane', { trip });
        case 'boat':
            return t(':trip by boat', { trip });
        case 'helicopter':
            return t(':trip by helicopter', { trip });
        default:
            return trip;
    }
}

function withCost(text: string, card: string | null, table: Table): string {
    return sentencesOf(
        text,
        card !== null &&
            t('It cost the :city card.', { city: cardName(card, table.map) }),
    );
}

/** One text as it is, and several as whole sentences. */
function sentencesOf(...texts: (string | false)[]): string {
    const parts = texts.filter((text) => text !== false);

    return parts.length === 1
        ? parts[0]
        : parts
              .map((text) => (text.endsWith('.') ? text : `${text}.`))
              .join(' ');
}

function nameOf(seat: number, { match }: Table): string {
    return match.seats[seat].name;
}

function cityList(cards: string[], map: Table['map']): string {
    return listed(cards.map((card) => cardName(card, map)));
}
