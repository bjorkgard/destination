import type { ReactNode } from 'react';
import { TactileButton } from '@/components/table/tactile-button';
import { t, tc } from '@/lib/i18n';
import {
    airliftTo,
    buildHere,
    cures,
    decidedPlace,
    eventsToFetch,
    grantIn,
    pawnsToAirlift,
    pawnsToMove,
    placeOf,
    placeOfCure,
    placeOfEvent,
    playableEvents,
    rows,
    trades,
    treatments,
    waysTo,
} from '../lib/choices';
import type { Decision, Way } from '../lib/choices';
import { cityFacts } from '../lib/facts';
import type { Picked } from '../lib/moment';
import { cardName, eventText, feverName } from '../lib/names';
import type { EventCard, Table } from '../types';
import { ActionRows } from './actions';
import { Choice, chooseCard } from './choice';
import { RolePawn } from './pawn';
import type { Sheet } from './sheets';
import { MoveButton, SlipButton, SlipContent } from './slip-frame';
import type { Sender } from './slip-frame';
import { Station } from './station';
import { Taken } from './taken';
import { useArrowKeys } from './use-arrow-keys';

type PickedOf<Kind extends Picked['kind']> = Extract<Picked, { kind: Kind }>;

export type ChoiceProps = {
    table: Table;
    /** The card, the station, the fever or the trade that is chosen on the slip. */
    choice: string | null;
    /** The cards of the hand that are chosen to pay for a cure or to discard. */
    cards: string[];
    sender: Sender;
    /** Null lets go. */
    onPick: (picked: Picked) => void;
    onChoose: (choice: string) => void;
    onPressCity: (cityId: string) => void;
    onClose: () => void;
    onOpenSheet: (sheet: Sheet) => void;
    onStop: () => void;
};

/** What the person has picked: what it costs, what is left to choose, and one button named after the move. */
export function PickedSlip({
    picked,
    ...props
}: ChoiceProps & { picked: Picked }) {
    switch (picked.kind) {
        case 'actions':
            return <ActionsSlip {...props} />;
        case 'city':
            return <CitySlip picked={picked} {...props} />;
        case 'cities':
            return <CitiesSlip picked={picked} {...props} />;
        case 'treat':
            return <TreatSlip {...props} />;
        case 'share':
            return <ShareSlip {...props} />;
        case 'role':
            return <RoleSlip picked={picked} {...props} />;
        case 'build':
            return <BuildSlip {...props} />;
        case 'cure':
            return <CureSlip {...props} />;
        case 'stop':
            return <StopSlip {...props} />;
        case 'events':
            return <EventsSlip {...props} />;
        case 'event':
            return <EventSlip picked={picked} {...props} />;
    }
}

function ActionsSlip({ table, sender, onPick, onClose }: ChoiceProps) {
    return (
        <SlipContent title={t('What you can do now')} onClose={onClose}>
            <div className="grid gap-2">
                <Taken table={table} sender={sender} />
                <ActionRows
                    list={rows(table)}
                    picked={null}
                    isSlip
                    onPick={(name) =>
                        // The row only says that a press on the map does it.
                        name === 'move' ? onClose() : onPick({ kind: name })
                    }
                />
            </div>
        </SlipContent>
    );
}

function CitySlip({
    picked: { cityId, pawn, way: wanted },
    table,
    choice,
    sender,
    onPick,
    onChoose,
    onClose,
}: ChoiceProps & { picked: PickedOf<'city'> }) {
    const { match, map } = table;
    const city = cardName(cityId, map);
    const ways = waysTo(match, cityId, pawn);
    const way = ways.find((one) => one.way === wanted) ?? ways.at(0);
    const facts = cityFacts(cityId, table).join('. ');

    if (way === undefined) {
        return <SlipContent title={city} text={facts} onClose={onClose} />;
    }

    const traveller = match.seats[pawn ?? match.seat];
    const journey = t(':from to :to', {
        from: cardName(traveller.cityId, map),
        to: city,
    });

    return (
        <SlipContent
            title={pawn === null ? journey : `${traveller.name}: ${journey}`}
            text={
                <>
                    {ways.length > 1
                        ? t('1 action. Choose how to pay.')
                        : way.options === null && way.cost === null
                          ? t('1 action. No card.')
                          : t('1 action and a card.')}{' '}
                    <span className="text-ink-soft">{facts}</span>
                </>
            }
            onClose={onClose}
            buttons={
                <MoveButton place={decidedPlace(way, choice)} sender={sender}>
                    {way.way === 'drive-or-ferry'
                        ? t('Go there')
                        : t('Fly there')}
                </MoveButton>
            }
        >
            <div className="grid gap-1">
                {/* One way is no choice, but its price is still told. */}
                {ways.length === 1 ? (
                    <p className="font-semibold">
                        {wayText(way, table, pawn, cityId)}
                    </p>
                ) : (
                    <Choice
                        label={t('How to travel')}
                        options={ways.map((one) => ({
                            id: one.way,
                            text: wayText(one, table, pawn, cityId),
                        }))}
                        chosen={way.way}
                        onChoose={(next) =>
                            onPick({
                                kind: 'city',
                                cityId,
                                pawn,
                                way: next as Way['way'],
                            })
                        }
                    />
                )}
                {way.options !== null && (
                    <div ref={bringIntoView}>
                        <Options
                            label={t('Choose a card, here or in your hand')}
                            decision={way}
                            table={table}
                            chosen={choice}
                            onChoose={onChoose}
                        />
                    </div>
                )}
            </div>
        </SlipContent>
    );
}

/** Under three ways the field for the card would lie below what the slip shows. */
const bringIntoView = (element: HTMLElement | null) =>
    element?.scrollIntoView({ block: 'nearest' });

function wayText(
    { way, cost }: Way,
    { match, map }: Table,
    pawn: number | null,
    cityId: string,
): string {
    const city = cost === null ? '' : cardName(cost, map);

    switch (way) {
        case 'drive-or-ferry':
            return t('Drive or ferry, no card');
        case 'shuttle-flight':
            return t('Shuttle flight, no card');
        case 'to-pawn': {
            const names = match.seats
                .filter(
                    (seat, index) =>
                        index !== (pawn ?? match.seat) &&
                        seat.cityId === cityId,
                )
                .map(({ name }) => name);

            return names.length === 0
                ? t('To another pawn, no card')
                : t("To :name's pawn, no card", { name: names[0] });
        }
        case 'direct-flight':
            return t('Direct flight, :city card', { city });
        case 'charter-flight':
            return t('Charter flight, :city card', { city });
        case 'station-flight':
            return t("Your role's flight, any city card, once");
    }
}

/** What must be given up: cards or stations by name. None is chosen from the start, also when there is only one. */
function Options({
    label,
    icon,
    decision,
    table: { map },
    chosen,
    onChoose,
}: {
    label: string;
    icon?: ReactNode;
    decision: Decision;
    table: Table;
    chosen: string | null;
    onChoose: (id: string) => void;
}) {
    return (
        <Choice
            label={label}
            icon={icon}
            options={(decision.options ?? []).map(({ id }) => ({
                id,
                text: cardName(id, map),
            }))}
            chosen={chosen}
            onChoose={onChoose}
        />
    );
}

function CitiesSlip({
    picked: { cityIds },
    table,
    onPressCity,
    onClose,
}: ChoiceProps & { picked: PickedOf<'cities'> }) {
    return (
        <SlipContent
            title={t('Which city?')}
            onClose={onClose}
            buttons={cityIds.map((id) => (
                <SlipButton
                    key={id}
                    data-city-row={id}
                    variant="white"
                    onClick={() => onPressCity(id)}
                >
                    {cardName(id, table.map)}
                </SlipButton>
            ))}
        />
    );
}

function TreatSlip({ table, choice, sender, onChoose, onClose }: ChoiceProps) {
    const { match, map } = table;
    const all = treatments(match);
    const chosen = all.find(({ fever }) => fever === choice) ?? all.at(0);
    const takes = ({ takes: taken, pieces, fever }: (typeof all)[number]) =>
        match.cured.includes(fever)
            ? t('cured: takes all :count', { count: pieces })
            : taken === pieces
              ? t('takes all :count', { count: pieces })
              : t('takes :count of :total', { count: taken, total: pieces });

    if (chosen === undefined) {
        return null;
    }

    return (
        <SlipContent
            title={t('Treat a fever in :city', {
                city: cardName(match.seats[match.seat].cityId, map),
            })}
            text={
                all.length === 1
                    ? `${t('1 action. No card.')} ${feverName(chosen.fever)}: ${takes(chosen)}`
                    : t('1 action. No card.')
            }
            onClose={onClose}
            buttons={
                <MoveButton place={chosen.place} sender={sender}>
                    {t('Treat :fever', { fever: feverName(chosen.fever) })}
                </MoveButton>
            }
        >
            {all.length > 1 && (
                <Choice
                    label={t('Which fever?')}
                    options={all.map((one) => ({
                        id: one.fever,
                        text: feverName(one.fever),
                        detail: takes(one),
                    }))}
                    chosen={chosen.fever}
                    onChoose={onChoose}
                />
            )}
        </SlipContent>
    );
}

/** All trades in one list. The place of each names it, since two players can hold the same choice. */
export function tradeOptions({ match, map }: Table) {
    const { gives, takes } = trades(match);
    const nameOf = (seat: number) => match.seats[seat].name;

    return [
        ...gives.flatMap(({ card, to }) =>
            to.map(({ seat, place }) => ({
                place,
                card,
                seat,
                text: t('Give the :city card to :name', {
                    city: cardName(card, map),
                    name: nameOf(seat),
                }),
            })),
        ),
        ...takes.map(({ card, seat, place }) => ({
            place,
            card,
            seat,
            text: t('Take the :city card from :name', {
                city: cardName(card, map),
                name: nameOf(seat),
            }),
        })),
    ];
}

function ShareSlip({ table, choice, sender, onChoose, onClose }: ChoiceProps) {
    const all = tradeOptions(table);
    const chosen =
        all.find(({ place }) => String(place) === choice) ??
        (all.length === 1 ? all[0] : undefined);

    return (
        <SlipContent
            title={t('Share a card')}
            text={
                all.length === 1
                    ? `${all[0].text}. ${t('1 action.')}`
                    : t('1 action.')
            }
            onClose={onClose}
            buttons={
                <MoveButton place={chosen?.place ?? null} sender={sender}>
                    {chosen === undefined
                        ? chooseCard()
                        : t('Ask :name', {
                              name: table.match.seats[chosen.seat].name,
                          })}
                </MoveButton>
            }
        >
            {all.length > 1 && (
                <Choice
                    label={chooseCard()}
                    options={all.map(({ place, text }) => ({
                        id: String(place),
                        text,
                    }))}
                    chosen={chosen === undefined ? null : String(chosen.place)}
                    onChoose={onChoose}
                />
            )}
        </SlipContent>
    );
}

function RoleSlip({
    picked: { pawn },
    table,
    choice,
    sender,
    onPick,
    onChoose,
    onClose,
    onOpenSheet,
}: ChoiceProps & { picked: PickedOf<'role'> }) {
    const { match, map } = table;
    const { role } = match.seats[match.seat];

    if (role === 'contingency-planner') {
        const events = eventsToFetch(match);

        return (
            <SlipContent
                title={t('Fetch a used event')}
                text={t('1 action. It leaves the match when it is played.')}
                onClose={onClose}
                buttons={
                    <MoveButton
                        place={
                            events.find(({ event }) => event === choice)
                                ?.place ?? null
                        }
                        sender={sender}
                    >
                        {t('Put it on my card')}
                    </MoveButton>
                }
            >
                <Choice
                    label={t('Choose an event')}
                    options={events.map(({ event }) => ({
                        id: event,
                        text: cardName(event, map),
                        detail: eventText(event),
                    }))}
                    chosen={choice}
                    onChoose={onChoose}
                />
            </SlipContent>
        );
    }

    if (role === 'dispatcher' && pawn === undefined) {
        return (
            <PawnsSlip
                title={t('Which pawn?')}
                pawns={pawnsToMove(match).filter((seat) => seat !== null)}
                table={table}
                onChoose={(seat) =>
                    seat !== null && onPick({ kind: 'role', pawn: seat })
                }
                onClose={onClose}
            />
        );
    }

    return (
        <SlipContent
            title={
                pawn === undefined
                    ? t('Fly anywhere')
                    : t("Move :name's pawn", {
                          name: match.seats[pawn].name,
                      })
            }
            text={
                pawn === undefined
                    ? t(
                          'Press a city on the map. Then choose the card that pays.',
                      )
                    : t('Press a city on the map')
            }
            onClose={onClose}
            onOpenCities={() => onOpenSheet({ kind: 'cities' })}
        />
    );
}

/** A press on a name chooses the pawn, since nothing is spent yet. */
function PawnsSlip({
    title,
    pawns,
    table: { match, map },
    onChoose,
    onClose,
}: {
    title: string;
    /** By seat. Null is the own pawn. */
    pawns: (number | null)[];
    table: Table;
    onChoose: (pawn: number | null) => void;
    onClose: () => void;
}) {
    return (
        <SlipContent
            title={title}
            onClose={onClose}
            buttons={
                // Two rows of four lines each are the most that the slip has room for. Large text has one column, where the page scrolls.
                <div className="grid w-full grid-cols-2 gap-2 @max-[16rem]/table:grid-cols-1">
                    {pawns.map((pawn) => {
                        const seat = pawn ?? match.seat;
                        const { name, role, cityId } = match.seats[seat];

                        return (
                            <TactileButton
                                key={pawn}
                                variant="white"
                                onClick={() => onChoose(pawn)}
                                className="min-h-11 justify-start px-1.5 py-1 text-start text-small/4 font-semibold"
                            >
                                <span className="flex items-center gap-1">
                                    {/* Over each other they leave the width to the name and the city. */}
                                    <RolePawn
                                        seat={seat}
                                        role={role}
                                        className="flex-col gap-0.5"
                                    />
                                    <span>
                                        <span className="line-clamp-2 wrap-anywhere">
                                            {name}
                                        </span>{' '}
                                        {/* Without the name, so that "in" stays with the city. */}
                                        <span className="block">
                                            {t(':name in :city', {
                                                name: '',
                                                city: cardName(cityId, map),
                                            }).trim()}
                                        </span>
                                    </span>
                                </span>
                            </TactileButton>
                        );
                    })}
                </div>
            }
        />
    );
}

function BuildSlip({ table, ...props }: ChoiceProps) {
    const { match, map } = table;
    const { cityId, role } = match.seats[match.seat];
    const city = cardName(cityId, map);

    return (
        <StationSlip
            title={t('Build a station in :city', { city })}
            text={
                role === 'operations-expert'
                    ? t('1 action. No card.')
                    : t('1 action and the :city card', { city })
            }
            decision={buildHere(match)}
            table={table}
            {...props}
        />
    );
}

/** When all stations are out, one of them moves, and the person says which. */
function StationSlip({
    title,
    text,
    decision,
    table,
    choice,
    sender,
    onChoose,
    onClose,
}: Pick<ChoiceProps, 'table' | 'choice' | 'sender' | 'onChoose' | 'onClose'> & {
    title: string;
    text: string;
    decision: Decision | null;
}) {
    if (decision === null) {
        return null;
    }

    const isMoving = decision.options !== null;

    return (
        <SlipContent
            title={title}
            text={
                isMoving
                    ? `${text.replace(/\.?$/, '.')} ${t('All :count stations are out. Which one moves?', { count: table.rules.stations })}`
                    : text
            }
            onClose={onClose}
            buttons={
                <MoveButton
                    place={decidedPlace(decision, choice)}
                    sender={sender}
                >
                    {isMoving ? t('Move it here') : t('Build here')}
                </MoveButton>
            }
        >
            {isMoving && (
                <Options
                    label={t('Choose a station')}
                    icon={<Station className="size-5" />}
                    decision={decision}
                    table={table}
                    chosen={choice}
                    onChoose={onChoose}
                />
            )}
        </SlipContent>
    );
}

function CureSlip({ table, cards, sender, onClose }: ChoiceProps) {
    const { match, map } = table;
    const [cure] = cures(match);

    if (cure === undefined) {
        return null;
    }

    const kept = cure.cards.filter((card) => !cards.includes(card));
    const missing = cure.count - cards.length;

    return (
        <SlipContent
            title={`${t('Find a cure')}: ${feverName(cure.fever)}`}
            text={t('1 action. Pays with :count of your :total cards.', {
                count: cure.count,
                total: match.seats[match.seat].cards.length,
            })}
            onClose={onClose}
            buttons={
                <MoveButton place={placeOfCure(match, cards)} sender={sender}>
                    {t('Use these :count cards', { count: cure.count })}
                </MoveButton>
            }
        >
            <p>
                {missing > 0
                    ? tc('Choose :count more|Choose :count more', missing)
                    : missing < 0
                      ? tc('Put :count back|Put :count back', -missing)
                      : kept.length > 0 &&
                        t('You keep :city.', {
                            city: kept
                                .map((card) => cardName(card, map))
                                .join(', '),
                        })}
            </p>
        </SlipContent>
    );
}

function StopSlip({
    table: { match, rules },
    sender,
    onStop,
    onClose,
}: ChoiceProps) {
    return (
        <SlipContent
            title={tc(
                'Stop with :count action left?|Stop with :count actions left?',
                match.actionsLeft,
            )}
            text={
                match.quietNights > 0
                    ? t('Next: draw :count cards. The fevers do not spread.', {
                          count: rules.cardsPerDraw,
                      })
                    : t(
                          'Next: draw :cards cards, then the fevers spread to :cities cities.',
                          {
                              cards: rules.cardsPerDraw,
                              cities: match.infectionRate,
                          },
                      )
            }
            onClose={onClose}
            buttons={
                <MoveButton
                    place={placeOf(match, 'pass')}
                    // Not the place alone, since the draw is sent after it.
                    sender={{ ...sender, onSend: onStop }}
                >
                    {t('End actions and draw')}
                </MoveButton>
            }
        />
    );
}

function EventsSlip({ table, onPick, onClose }: ChoiceProps) {
    const keys = useArrowKeys<HTMLUListElement>();

    return (
        <SlipContent title={t('Choose an event')} onClose={onClose}>
            <ul {...keys} className="grid gap-1">
                {playableEvents(table.match).map((event) => (
                    <li key={event} className="grid">
                        <button
                            type="button"
                            onClick={() =>
                                onPick({ kind: 'event', event, cityId: null })
                            }
                            className="min-h-11 cursor-pointer rounded-enamel border border-key bg-enamel-white px-2.5 py-1 text-start outline-none hover:bg-white focus-visible:focus-table"
                        >
                            <span className="block font-semibold">
                                {cardName(event, table.map)}
                            </span>{' '}
                            {eventText(event)}
                        </button>
                    </li>
                ))}
            </ul>
        </SlipContent>
    );
}

function EventSlip({
    picked,
    table,
    choice,
    sender,
    onPick,
    onChoose,
    onClose,
    onOpenSheet,
}: ChoiceProps & { picked: PickedOf<'event'> }) {
    const { match, map } = table;
    const { event, cityId, pawn } = picked;
    const name = cardName(event, map);
    const askForCity = (text: string) => (
        <SlipContent
            title={name}
            text={text}
            onClose={onClose}
            onOpenCities={() => onOpenSheet({ kind: 'cities' })}
        />
    );

    switch (event) {
        case 'airlift': {
            if (pawn === undefined) {
                return (
                    <PawnsSlip
                        title={`${name}: ${t('Which pawn?')}`}
                        pawns={pawnsToAirlift(match)}
                        table={table}
                        onChoose={(next) => onPick({ ...picked, pawn: next })}
                        onClose={onClose}
                    />
                );
            }

            const traveller = match.seats[pawn ?? match.seat];

            if (cityId === null) {
                return askForCity(
                    `${traveller.name}: ${t('Press a city on the map')}`,
                );
            }

            return (
                <SlipContent
                    title={name}
                    text={`${traveller.name}: ${t(':from to :to', {
                        from: cardName(traveller.cityId, map),
                        to: cardName(cityId, map),
                    })}. ${t('It takes no action.')}`}
                    onClose={onClose}
                    buttons={
                        <MoveButton
                            place={airliftTo(match, pawn, cityId)}
                            sender={sender}
                        >
                            {t('Fly there')}
                        </MoveButton>
                    }
                />
            );
        }
        case 'government-grant':
            return cityId === null ? (
                askForCity(t('Press a city without a station'))
            ) : (
                <StationSlip
                    title={t('Build a station in :city', {
                        city: cardName(cityId, map),
                    })}
                    text={`${name}. ${t('No card needed')}.`}
                    decision={grantIn(match, cityId)}
                    table={table}
                    choice={choice}
                    sender={sender}
                    onChoose={onChoose}
                    onClose={onClose}
                />
            );
        case 'resilient-population':
            return (
                <EventQuestion
                    event={event}
                    table={table}
                    onClose={onClose}
                    button={
                        <SlipButton
                            onClick={() =>
                                onOpenSheet({ kind: 'resilient-population' })
                            }
                        >
                            {t('Choose an infection card')}
                        </SlipButton>
                    }
                />
            );
        case 'forecast':
        case 'one-quiet-night':
            return (
                <EventQuestion
                    event={event}
                    table={table}
                    onClose={onClose}
                    button={
                        <MoveButton
                            place={placeOfEvent(match, event)}
                            sender={sender}
                        >
                            {event === 'forecast'
                                ? t('Play :event', { event: name })
                                : t('Play it')}
                        </MoveButton>
                    }
                />
            );
    }
}

function EventQuestion({
    event,
    table: { map },
    button,
    onClose,
}: {
    event: EventCard;
    table: Table;
    button: ReactNode;
    onClose: () => void;
}) {
    return (
        <SlipContent
            title={cardName(event, map)}
            text={`${eventText(event)} ${t('It takes no action.')}`}
            buttons={button}
            onClose={onClose}
        />
    );
}
