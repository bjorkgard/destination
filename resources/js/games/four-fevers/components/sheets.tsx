import { ArrowDown, ArrowUp, ChevronDown } from 'lucide-react';
import { use, useId } from 'react';
import type { ReactNode } from 'react';
import {
    SheetDialog,
    SheetDialogContent,
} from '@/components/table/sheet-dialog';
import { TactileButton } from '@/components/table/tactile-button';
import { openSheetHeading } from '@/hooks/use-focus-fallback';
import { t } from '@/lib/i18n';
import { cardsToTakeOut, placeOf } from '../lib/choices';
import type { Place } from '../lib/choices';
import { contentsOf } from '../lib/city-picture';
import { tell } from '../lib/events';
import {
    cityFacts,
    cityGroups,
    linksOf,
    piecesLeft,
    protectedCities,
} from '../lib/facts';
import {
    cardName,
    feverName,
    feverOf,
    isEventCard,
    listed,
    roleName,
} from '../lib/names';
import { forecastOrder } from '../lib/picks';
import { ROLES, abilitiesOf } from '../lib/roles';
import type { Ability } from '../lib/roles';
import { FEVERS } from '../types';
import type { Match, MatchEvent, Role, Table } from '../types';
import { isFinal } from '../use-match';
import type { Message } from '../use-match';
import { CardDrawing } from './card-picture';
import { RadioRow } from './choice';
import { EventShape, FeverShape } from './fever';
import { LeaveMatch } from './leave-match';
import { RolePawn } from './pawn';
import { TableMessage } from './slip';
import type { MessageHandlers } from './slip';
import { IsLockedContext } from './slip-frame';
import { Station } from './station';
import { Taken } from './taken';
import { SlipTime, TimeContext } from './time';
import { useArrowKeys } from './use-arrow-keys';

/** What lies above the table. Only one is open at a time. */
export type Sheet =
    | {
          kind:
              | 'cities'
              | 'tracks'
              | 'fevers'
              | 'player-cards'
              | 'infection-cards'
              | 'since'
              | 'forecast'
              | 'resilient-population'
              | 'leave';
      }
    | { kind: 'player'; seat: number };

type SheetProps = {
    table: Table;
    /** Everything since the person's own last move. */
    events: MatchEvent[];
    /** The cities that can be chosen. Null while nothing asks for one. */
    goals: Map<string, 'free' | 'card'> | null;
    /** The cards of the Forecast as the person has laid them. */
    order: string[];
    /** The used infection card that is chosen for Resilient Population. */
    choice: string | null;
    sending: Place | null;
    onPressCity: (cityId: string) => void;
    onOrder: (cards: string[]) => void;
    onChoose: (cityId: string) => void;
    onSend: (place: Place, cards?: string[]) => void;
    onTakeBack: () => void;
    /** Marks them on the map, under the sheet. */
    onShowProtected: () => void;
    /** Plays the last chain of outbreaks on the map, under the sheet. Undefined when there is none to show. */
    onShowAgain?: () => void;
};

/** Everything that is looked up and not on the table all the time. */
export function Sheets({
    sheet,
    message,
    onTryAgain,
    onCheck,
    onDismiss,
    onAskNow,
    isAsking,
    onTakeSeat,
    isTakingSeat,
    time = null,
    onClose,
    onCloseAutoFocus,
    ...props
}: SheetProps &
    MessageHandlers & {
        sheet: Sheet | null;
        /** A failure. The slip lies under the sheet, where nobody can reach it. */
        message: Message | null;
        /** The seconds left for whoever orders the cards of a Forecast. */
        time?: number | null;
        onClose: () => void;
        /** Where the focus goes when it has closed. */
        onCloseAutoFocus: (event: Event) => void;
    }) {
    return (
        <SheetDialog
            open={sheet !== null}
            onOpenChange={(isOpen) => {
                if (!isOpen) {
                    onClose();
                }
            }}
        >
            {sheet !== null && (
                <SheetDialogContent
                    title={titleOf(sheet, props.table)}
                    aria-describedby={undefined}
                    onOpenAutoFocus={
                        sheet.kind === 'since' || sheet.kind === 'player'
                            ? focusTitle
                            : undefined
                    }
                    onCloseAutoFocus={onCloseAutoFocus}
                >
                    {message !== null && (
                        <TableMessage
                            message={message}
                            onTryAgain={onTryAgain}
                            onCheck={onCheck}
                            onDismiss={onDismiss}
                            onAskNow={onAskNow}
                            isAsking={isAsking}
                            onTakeSeat={onTakeSeat}
                            isTakingSeat={isTakingSeat}
                        />
                    )}
                    <IsLockedContext value={isFinal(message)}>
                        <TimeContext value={time}>
                            {sheet.kind === 'leave' ? (
                                <LeaveMatch
                                    match={props.table.match}
                                    onClose={onClose}
                                />
                            ) : (
                                contentOf(sheet, props)
                            )}
                        </TimeContext>
                    </IsLockedContext>
                </SheetDialogContent>
            )}
        </SheetDialog>
    );
}

/** For a sheet to read: its first button lies far down, or is "Take back". */
function focusTitle(event: Event) {
    event.preventDefault();
    openSheetHeading()?.focus();
}

function titleOf(sheet: Sheet, { match }: Table): string {
    switch (sheet.kind) {
        case 'cities':
            return t('Cities');
        case 'player':
            return match.seats[sheet.seat].name;
        case 'tracks':
            return t('Outbreaks and infection rate');
        case 'fevers':
            return t('The four fevers');
        case 'player-cards':
            return t('Player cards');
        case 'infection-cards':
            return t('Infection cards');
        case 'since':
            return t('This turn');
        case 'forecast':
            return placeOf(match, 'order_forecast') === null
                ? t(':name orders the infection cards', {
                      name: match.seats[match.seatToAct].name,
                  })
                : t('Order the cards');
        case 'resilient-population':
            return t('Resilient Population');
        case 'leave':
            return t('Leave the match');
    }
}

function contentOf(
    sheet: Exclude<Sheet, { kind: 'leave' }>,
    props: SheetProps,
): ReactNode {
    switch (sheet.kind) {
        case 'cities':
            return <Cities {...props} />;
        case 'player':
            return <Player seat={sheet.seat} {...props} />;
        case 'tracks':
            return <Tracks {...props.table} />;
        case 'fevers':
            return <Fevers {...props.table} />;
        case 'player-cards':
            return <PlayerCards {...props.table} />;
        case 'infection-cards':
            return <InfectionCards {...props.table} />;
        case 'since':
            return <Since {...props} />;
        case 'forecast':
            return <Forecast {...props} />;
        case 'resilient-population':
            return <ResilientPopulation {...props} />;
    }
}

/** Everything that a press on the map can do. */
function Cities({ table, goals, onPressCity }: SheetProps) {
    return cityGroups(table, goals).map(({ name, cities }) => (
        <Part key={name} heading={name}>
            <CityList cities={cities} table={table} onPressCity={onPressCity} />
        </Part>
    ));
}

function CityList({
    cities,
    table,
    onPressCity,
}: Pick<SheetProps, 'table' | 'onPressCity'> & {
    cities: ReturnType<typeof cityGroups>[number]['cities'];
}) {
    const keys = useArrowKeys<HTMLUListElement>();

    return (
        <ul {...keys} className="grid gap-1">
            {cities.map(({ id, name }) => (
                <li key={id} className="grid">
                    <button
                        type="button"
                        data-city-row={id}
                        onClick={() => onPressCity(id)}
                        className="min-h-11 cursor-pointer rounded-enamel border border-line px-3 py-1.5 text-start outline-none hover:bg-sheet-soft focus-visible:focus-table"
                    >
                        <span className="flex flex-wrap items-center justify-between gap-x-3">
                            <span className="text-label font-semibold">
                                {name}
                            </span>
                            <StandingIn cityId={id} match={table.match} />
                        </span>
                        <span className="block text-small text-ink-soft">
                            {[
                                ...cityFacts(id, table),
                                linksOf(id, table.map),
                            ].join('. ')}
                        </span>
                    </button>
                </li>
            ))}
        </ul>
    );
}

/** The pawns and the house in a city, drawn. The text under them names them. */
function StandingIn({ cityId, match }: { cityId: string; match: Match }) {
    const { pawns, hasStation } = contentsOf(match, cityId);

    return (
        (pawns.length > 0 || hasStation) && (
            <span className="flex items-center gap-3">
                {pawns.map((seat) => (
                    <RolePawn
                        key={seat}
                        seat={seat}
                        role={match.seats[seat].role}
                    />
                ))}
                {hasStation && <Station className="size-4" />}
            </span>
        )
    );
}

/** The role and the hand of one, the others below (R4.3), and last the roles that nobody has. So each has all seven. */
function Player({
    seat,
    table,
    onShowProtected,
}: SheetProps & { seat: number }) {
    const { seats } = table.match;
    const roleCard = (role: Role) => (
        <RoleCard role={role} table={table} onShowProtected={onShowProtected} />
    );

    return (
        <>
            <Part heading={roleName(seats[seat].role)}>
                {roleCard(seats[seat].role)}
            </Part>
            <Hand seat={seat} table={table} />
            {seats.map(
                ({ name, role }, other) =>
                    other !== seat && (
                        <Part key={other} heading={name}>
                            <Hand seat={other} table={table} />
                            <Fold title={t('What the role does')}>
                                {roleCard(role)}
                            </Fold>
                        </Part>
                    ),
            )}
            <Fold title={t('The other roles')}>
                {ROLES.filter((role) =>
                    seats.every((one) => one.role !== role),
                ).map((role) => (
                    <Part key={role} heading={roleName(role)}>
                        {roleCard(role)}
                    </Part>
                ))}
            </Fold>
        </>
    );
}

/** The portrait, and what the role does and costs in words. */
function RoleCard({
    role,
    table,
    onShowProtected,
}: Pick<SheetProps, 'table' | 'onShowProtected'> & { role: Role }) {
    const cities =
        role === 'quarantine-specialist' ? protectedCities(table) : [];

    return (
        <>
            <div className="flex items-start gap-3">
                <CardDrawing
                    name={role}
                    map={table.map}
                    className="size-24 shrink-0 rounded-piece"
                />
                <ul className="grid min-w-0 flex-1 gap-2">
                    {abilitiesOf(role).map(({ kind, text }) => (
                        <li key={text}>
                            <b className="block text-small font-semibold text-ink-soft">
                                {costText(kind)}
                            </b>
                            {text}
                        </li>
                    ))}
                </ul>
            </div>
            {cities.length > 0 && (
                <>
                    <p>
                        {t('Protected: :cities', {
                            cities: listed(
                                cities.map((id) => cardName(id, table.map)),
                            ),
                        })}
                    </p>
                    <TactileButton
                        variant="white"
                        onClick={onShowProtected}
                        className="min-h-11 justify-self-start px-3 py-1.5"
                    >
                        {t('Show protected cities')}
                    </TactileButton>
                </>
            )}
        </>
    );
}

function costText(kind: Ability['kind']): string {
    switch (kind) {
        case 'action':
            return t('Takes an action');
        case 'change':
            return t('Changes an action');
        case 'always':
            return t('By itself');
    }
}

function Hand({ seat, table: { match, map } }: { seat: number; table: Table }) {
    const { role, cityId, cards, storedEvent } = match.seats[seat];

    return (
        <div className="grid gap-1">
            <p className="flex items-center gap-2">
                <RolePawn seat={seat} role={role} />
                {t(':role, in :city', {
                    role: roleName(role),
                    city: cardName(cityId, map),
                })}
            </p>
            {cards.length === 0 && (
                <p className="text-ink-soft">{t('No cards')}</p>
            )}
            <Cards cards={cards} match={match} map={map} />
            {storedEvent !== null && (
                <p className="flex items-center gap-2">
                    <EventShape className="size-4" />
                    {t('On the role card: :event', {
                        event: cardName(storedEvent, map),
                    })}
                </p>
            )}
        </div>
    );
}

/** By fever, with the events last. */
function Cards({
    cards,
    match,
    map,
}: { cards: string[] } & Pick<Table, 'match' | 'map'>) {
    const events = cards.filter(isEventCard);

    return (
        <ul className="grid gap-1">
            {FEVERS.map((fever) => {
                const names = cards
                    .filter((card) => feverOf(card, match, map) === fever)
                    .map((card) => cardName(card, map));

                return (
                    names.length > 0 && (
                        <li key={fever} className="flex gap-2">
                            <FeverShape fever={fever} className="mt-1 size-4" />
                            <span className="min-w-0">
                                <b className="font-semibold">
                                    {feverName(fever)}:
                                </b>{' '}
                                {listed(names)}
                            </span>
                        </li>
                    )
                );
            })}
            {events.length > 0 && (
                <li className="flex gap-2">
                    <EventShape className="mt-1 size-4" />
                    <span className="min-w-0">
                        <b className="font-semibold">{t('Events')}:</b>{' '}
                        {listed(events.map((card) => cardName(card, map)))}
                    </span>
                </li>
            )}
        </ul>
    );
}

function Tracks({ match, rules }: Table) {
    const next = rules.infectionRates.at(match.infectionStep);

    return (
        <>
            <p>
                {t('Outbreaks: :count of :total', {
                    count: match.outbreaks,
                    total: rules.outbreaks,
                })}
                . {t('The team loses at :total.', { total: rules.outbreaks })}
            </p>
            <p>
                {t('Infection rate: :count', { count: match.infectionRate })}.{' '}
                {t('So many infection cards are turned at the end of a turn.')}
            </p>
            {next !== undefined && (
                <p>
                    {t('The next epidemic makes it :count.', { count: next })}
                </p>
            )}
        </>
    );
}

function Fevers(table: Table) {
    const { match, map, rules } = table;

    return (
        <ul className="grid gap-4">
            {FEVERS.map((fever) => {
                const left = piecesLeft(fever, match, rules);
                const isCured = match.cured.includes(fever);
                const full = map.cities
                    .filter(
                        ({ id }) =>
                            match.pieces[id]?.[fever] === rules.piecesPerCity,
                    )
                    .map(({ id }) => cardName(id, map));

                return (
                    <li key={fever} className="flex gap-2">
                        <FeverShape fever={fever} className="mt-1 size-4" />
                        <div className="min-w-0">
                            <b className="font-semibold">{feverName(fever)}</b>
                            <p>
                                {t(':count left of :total', {
                                    count: left,
                                    total: rules.piecesPerFever,
                                })}
                                {'. '}
                                {!isCured
                                    ? t('Not cured')
                                    : left === rules.piecesPerFever
                                      ? t('Eradicated')
                                      : t('Cured')}
                                .
                            </p>
                            {full.length > 0 && (
                                <p>
                                    {t('Cities with :count pieces: :cities', {
                                        count: rules.piecesPerCity,
                                        cities: listed(full),
                                    })}
                                </p>
                            )}
                        </div>
                    </li>
                );
            })}
        </ul>
    );
}

function PlayerCards({ match, map, rules }: Table) {
    // The rate goes up one step for each epidemic.
    const carriedOut = match.infectionStep - 1 + match.epidemicsLeft;

    return (
        <>
            <p>
                {t('Left: :count', { count: match.playerDeckCount })}.{' '}
                {t(
                    'The team loses when :count are needed and fewer are left.',
                    {
                        count: rules.cardsPerDraw,
                    },
                )}
            </p>
            <p>
                {t('Epidemic cards: :count of :total left', {
                    count: rules.epidemicCards - carriedOut,
                    total: rules.epidemicCards,
                })}
            </p>
            <Used cards={match.playerDiscard} match={match} map={map} />
        </>
    );
}

function InfectionCards({ match, map }: Table) {
    return (
        <>
            <p>{t('Left: :count', { count: match.infectionDeckCount })}</p>
            <Used cards={match.infectionDiscard} match={match} map={map} />
        </>
    );
}

function Used({
    cards,
    match,
    map,
}: { cards: string[] } & Pick<Table, 'match' | 'map'>) {
    return (
        <Part heading={t('Used cards: :count', { count: cards.length })}>
            {cards.length === 0 ? (
                <p className="text-ink-soft">{t('No cards')}</p>
            ) : (
                <Cards cards={cards} match={match} map={map} />
            )}
        </Part>
    );
}

/** The past: the actions of whoever has the turn, and below them all that came after the person's own last move. */
function Since({
    table,
    events,
    sending,
    onTakeBack,
    onShowAgain,
}: SheetProps) {
    const told = tell(events, table);

    return (
        <>
            <div className="grid gap-2">
                {table.match.taken.length === 0 && (
                    <p>{t('No action taken yet')}</p>
                )}
                <Taken table={table} sender={{ sending, onSend: onTakeBack }} />
            </div>
            <Part heading={t('Since your last move')}>
                {told.length === 0 ? (
                    <p>{t('Nothing has happened yet')}</p>
                ) : (
                    <ol className="grid list-decimal gap-1 ps-6">
                        {told.map(({ sequence, text }) => (
                            <li key={sequence}>{text}</li>
                        ))}
                    </ol>
                )}
                {onShowAgain && (
                    <TactileButton
                        variant="white"
                        onClick={onShowAgain}
                        className="mt-2 min-h-11 px-3 py-1.5"
                    >
                        {t('Show again')}
                    </TactileButton>
                )}
            </Part>
        </>
    );
}

/** The cards with one of them moved a step, up for -1 and down for 1. */
export function moved(cards: string[], index: number, step: -1 | 1): string[] {
    const other = index + step;

    return cards.map((card, place) =>
        place === index
            ? (cards[other] ?? card)
            : place === other && cards[index] !== undefined
              ? cards[index]
              : card,
    );
}

/** The others in a room see the order as it is laid, without the buttons. */
function Forecast({ table, order: own, sending, onOrder, onSend }: SheetProps) {
    const { match, map } = table;
    const place = placeOf(match, 'order_forecast');
    const order = place === null ? forecastOrder(match) : own;
    const isLocked = use(IsLockedContext);
    const keys = useArrowKeys<HTMLOListElement>();

    return (
        <>
            <div className="grid gap-2">
                <div className="flex items-center justify-between gap-2">
                    <p className="text-small font-semibold">
                        {t('Turned first')}
                    </p>
                    <SlipTime />
                </div>
                <ol {...keys} className="grid gap-1">
                    {/* By place and not by card, so that the button that was pressed keeps the focus and its place. */}
                    {order.map((card, index) => {
                        const name = cardName(card, map);
                        const fever = feverOf(card, match, map);

                        return (
                            <li
                                key={index}
                                // With large text the buttons go under the name.
                                className="flex min-h-11 flex-wrap items-center gap-2 rounded-enamel border border-line ps-3"
                            >
                                {fever !== null && <FeverShape fever={fever} />}
                                <span className="min-w-min flex-1 font-semibold">
                                    {index + 1}. {name}
                                </span>
                                {place !== null && (
                                    <div className="ms-auto flex gap-2">
                                        <OrderButton
                                            label={`${t('Up')}: ${name}`}
                                            isDisabled={index === 0}
                                            onClick={() =>
                                                onOrder(moved(order, index, -1))
                                            }
                                        >
                                            <ArrowUp
                                                className="size-5"
                                                aria-hidden
                                            />
                                        </OrderButton>
                                        <OrderButton
                                            label={`${t('Down')}: ${name}`}
                                            isDisabled={
                                                index === order.length - 1
                                            }
                                            onClick={() =>
                                                onOrder(moved(order, index, 1))
                                            }
                                        >
                                            <ArrowDown
                                                className="size-5"
                                                aria-hidden
                                            />
                                        </OrderButton>
                                    </div>
                                )}
                            </li>
                        );
                    })}
                </ol>
            </div>
            {!isLocked && place !== null && (
                <TactileButton
                    isBusy={sending !== null}
                    onClick={() => onSend(place, order)}
                >
                    {t('Lay them back')}
                </TactileButton>
            )}
        </>
    );
}

function OrderButton({
    label,
    isDisabled,
    onClick,
    children,
}: {
    label: string;
    isDisabled: boolean;
    onClick: () => void;
    children: ReactNode;
}) {
    return (
        <TactileButton
            variant="white"
            aria-label={label}
            isDisabled={isDisabled}
            onClick={onClick}
            className="min-h-11 px-2"
        >
            {children}
        </TactileButton>
    );
}

function ResilientPopulation({
    table: { match, map },
    choice,
    sending,
    onChoose,
    onSend,
}: SheetProps) {
    const name = useId();
    const isLocked = use(IsLockedContext);
    const options = cardsToTakeOut(match);
    const place = options.find(({ id }) => id === choice)?.place ?? null;

    return (
        <>
            <p>
                {t(
                    'Choose a used infection card. Its city is not drawn again in this match.',
                )}
            </p>
            {FEVERS.map((fever) => {
                const ofFever = options.filter(
                    ({ id }) => feverOf(id, match, map) === fever,
                );

                return (
                    ofFever.length > 0 && (
                        <Part key={fever} heading={feverName(fever)}>
                            <div className="grid grid-cols-[repeat(auto-fit,minmax(min(9rem,100%),1fr))] gap-1">
                                {ofFever.map(({ id }) => (
                                    <RadioRow
                                        key={id}
                                        name={name}
                                        text={cardName(id, map)}
                                        isChosen={id === choice}
                                        onChoose={() => onChoose(id)}
                                    />
                                ))}
                            </div>
                        </Part>
                    )
                );
            })}
            {!isLocked && (
                <div className="sticky -bottom-4 -mb-4 grid bg-sheet py-2 sm:-bottom-6 sm:-mb-6">
                    <TactileButton
                        isDisabled={place === null}
                        isBusy={sending !== null}
                        onClick={() => place !== null && onSend(place)}
                    >
                        {t('Take it out of the match')}
                    </TactileButton>
                </div>
            )}
        </>
    );
}

function Part({ heading, children }: { heading: string; children: ReactNode }) {
    return (
        <section className="grid gap-2">
            <h3 className="text-label font-semibold">{heading}</h3>
            {children}
        </section>
    );
}

/** Folded until it is pressed. */
function Fold({ title, children }: { title: string; children: ReactNode }) {
    return (
        <details className="group">
            <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-sheet text-label font-semibold outline-none hover:bg-sheet-soft focus-visible:focus-table [&::-webkit-details-marker]:hidden">
                <ChevronDown
                    className="size-5 shrink-0 group-open:rotate-180"
                    aria-hidden
                />
                {title}
            </summary>
            <div className="grid gap-4 ps-7 pt-1">{children}</div>
        </details>
    );
}
