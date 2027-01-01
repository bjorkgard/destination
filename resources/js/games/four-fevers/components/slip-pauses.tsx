import { Check, Circle } from 'lucide-react';
import { t, tc } from '@/lib/i18n';
import { answers, placeOf, playableEvents } from '../lib/choices';
import {
    lastAsked,
    lossOf,
    reasonText,
    tell,
    tellAsOne,
    tellLast,
} from '../lib/events';
import type { Picked } from '../lib/moment';
import { cardName, eventText, feverName, listed, roleName } from '../lib/names';
import { abilitiesOf } from '../lib/roles';
import { isRoom, waitingTitle } from '../lib/room-match';
import type { MatchEvent, Question, Table } from '../types';
import { PASS, WAIT } from '../use-match';
import { CardDrawing } from './card-picture';
import type { Sheet } from './sheets';
import { MoveButton, SlipButton, SlipContent } from './slip-frame';
import type { Sender } from './slip-frame';

export type PauseProps = {
    table: Table;
    /** Everything since the person's own last move. */
    events: MatchEvent[];
    sender: Sender;
    /** Until the match goes on by itself. Null when it does not. */
    secondsLeft: number | null;
    /** The person has pressed "Wait". */
    hasPressedWait: boolean;
    onPick: (picked: Picked) => void;
    onWait: () => void;
    /** "Do not play" in a room. In a solo match that is to go on. */
    onPass?: () => void;
    onFold: () => void;
    /** Plays the last chain of outbreaks on the map once more. Undefined when there is none to show. */
    onShowAgain?: () => void;
};

/** Longer than a step that goes on by itself, so that the time is worth reading. */
const SHORTEST_TIME = 2;

/** An offer to play the events that the person holds, or only what a bot does now. */
export function PauseSlip(props: PauseProps) {
    const { table, events, onFold } = props;
    const { match, map } = table;
    const offered = playableEvents(match);
    const news = tellLast(events, table);

    return (
        <SlipContent
            title={
                offered.length > 0
                    ? t('You can play an event now')
                    : t(":name's turn", {
                          name: match.seats[match.activeSeat].name,
                      })
            }
            text={
                <>
                    {offered.length === 1 && (
                        <p>
                            {cardName(offered[0], map)}: {eventText(offered[0])}
                        </p>
                    )}
                    {news !== undefined && (
                        <p className="line-clamp-3 text-ink-soft">{news}</p>
                    )}
                    <TimeLeft {...props} />
                </>
            }
            onClose={canFold(props) ? onFold : undefined}
            buttons={
                <PauseButtons
                    {...props}
                    // It tells only the last thing that happened. The chain is told, and shown again, in the sheet of all of it.
                    onShowAgain={undefined}
                    goOn={t('Go on')}
                />
            }
        />
    );
}

/** Whether a bot's turn stands still because the person pressed "Wait". On the own turn nobody waits. */
function isMatchWaiting({
    hasPressedWait,
    table: { match },
}: PauseProps): boolean {
    return hasPressedWait && match.activeSeat !== match.seat;
}

/** Not on the own turn. In a room the others wait after "Wait", so that has to be ended with a yes or a no. */
function canFold(props: PauseProps): boolean {
    const { match } = props.table;

    return (
        match.activeSeat !== match.seat &&
        !(isRoom(match) && isMatchWaiting(props))
    );
}

function TimeLeft(props: PauseProps) {
    const { secondsLeft } = props;

    if (isMatchWaiting(props)) {
        return <p className="font-semibold">{t('The match waits for you.')}</p>;
    }

    return secondsLeft === null || secondsLeft < SHORTEST_TIME ? null : (
        <p className="font-semibold">
            {tc(':count second left.|:count seconds left.', secondsLeft)}
        </p>
    );
}

/** To play comes first, then to wait where a clock runs, and last to let this one step go on. */
function PauseButtons({
    goOn,
    onShowAgain,
    ...props
}: PauseProps & { goOn: string }) {
    const {
        table: { match, map },
        sender,
        hasPressedWait,
        onPick,
        onWait,
        onPass,
    } = props;
    const offered = playableEvents(match);
    const isSending = sender.sending !== null;
    // The others in a room go on by themselves. A no is only for a match that waits for it.
    const isOffer = isRoom(match) && match.activeSeat !== match.seat;

    return (
        <>
            <PlayEventButton
                match={match}
                map={map}
                isDisabled={isSending}
                onPick={onPick}
            />
            {offered.length > 0 &&
                match.activeSeat !== match.seat &&
                !hasPressedWait && (
                    <SlipButton
                        variant="white"
                        isBusy={sender.sending === WAIT}
                        isDisabled={isSending}
                        onClick={onWait}
                    >
                        {t('Wait')}
                    </SlipButton>
                )}
            {!isOffer ? (
                <MoveButton
                    variant={offered.length > 0 ? 'white' : 'blue'}
                    place={placeOf(match, 'go_on')}
                    sender={sender}
                >
                    {isMatchWaiting(props) ? t('Do not play') : goOn}
                </MoveButton>
            ) : (
                (hasPressedWait || match.clock?.kind === 'pause') &&
                onPass && (
                    <SlipButton
                        variant="white"
                        isBusy={sender.sending === PASS}
                        isDisabled={isSending}
                        onClick={onPass}
                    >
                        {t('Do not play')}
                    </SlipButton>
                )
            )}
            <ShowAgainButton onShowAgain={onShowAgain} />
        </>
    );
}

function ShowAgainButton({ onShowAgain }: Pick<PauseProps, 'onShowAgain'>) {
    return (
        onShowAgain && (
            <SlipButton variant="white" onClick={onShowAgain}>
                {t('Show again')}
            </SlipButton>
        )
    );
}

/** Begins the event in the hand, or the choice between several. Nothing without any that can be played. */
function PlayEventButton({
    match,
    map,
    variant,
    isDisabled,
    onPick,
}: Pick<Table, 'match' | 'map'> &
    Pick<PauseProps, 'onPick'> & {
        variant?: 'white';
        isDisabled: boolean;
    }) {
    const offered = playableEvents(match);

    if (offered.length === 0) {
        return null;
    }

    const [event] = offered;
    const isOnly = offered.length === 1;

    return (
        <SlipButton
            variant={variant}
            isDisabled={isDisabled}
            onClick={() =>
                onPick(
                    isOnly
                        ? { kind: 'event', event, cityId: null }
                        : { kind: 'events' },
                )
            }
        >
            {isOnly
                ? t('Play :event', { event: cardName(event, map) })
                : t('Choose an event')}
        </SlipButton>
    );
}

/** The marks of the steps of an epidemic, each in a box of 24: a rising rate, a germ, and a card that goes on top of a pile. */
const STEP_MARKS = {
    rate: 'M4 21V15M10.5 21V10M18.5 21V3M14 7.5L18.5 3L23 7.5',
    hit: 'M12 6.5a5.5 5.5 0 1 0 0 11a5.5 5.5 0 1 0 0-11ZM12 1V6.5M12 17.5V23M1 12H6.5M17.5 12H23M4.2 4.2L8.1 8.1M15.9 15.9L19.8 19.8M19.8 4.2L15.9 8.1M8.1 15.9L4.2 19.8',
    reshuffle: 'M12 1V10M8 6L12 10L16 6M2 13L12 17.5L22 13M2 18L12 22.5L22 18',
};

/** An epidemic card, which is dark: the three steps, those that are done, and the one that comes when the match goes on. */
export function EpidemicSlip(props: PauseProps) {
    const { table, events, onFold } = props;
    const { match, map, rules } = table;
    const isShuffled = match.phase === 'second-epidemic';
    const drawn = events.findLast((event) => event.type === 'cards_drawn');
    const total =
        drawn?.data.cards.filter((card) => card === 'epidemic').length ??
        1 + match.epidemicsLeft;
    const hit = events.findLast(
        (event) => event.type === 'city_infected' && event.data.epidemic,
    );
    const shuffled = events.findLast(
        (event) => event.type === 'infection_shuffled',
    );
    // In the second epidemic the discard pile no longer holds what was shuffled.
    const onTop = !isShuffled
        ? match.infectionDiscard.length
        : shuffled?.type === 'infection_shuffled'
          ? shuffled.data.cards
          : undefined;

    return (
        <SlipContent
            title={
                total > 1
                    ? t('Epidemic :number of :total', {
                          number: total - match.epidemicsLeft,
                          total,
                      })
                    : t('Epidemic')
            }
            text={<TimeLeft {...props} />}
            isDark
            onClose={canFold(props) ? onFold : undefined}
            buttons={
                <PauseButtons
                    {...props}
                    goOn={
                        isShuffled
                            ? t('Go on to the second epidemic')
                            : t('Go on to the reshuffle')
                    }
                />
            }
        >
            <ol className="grid gap-0.5">
                <EpidemicStep
                    mark="rate"
                    name={t('Rate up')}
                    text={t('now :count cards', { count: match.infectionRate })}
                />
                {/* A page that was loaded after it does not know the city. */}
                {hit?.type === 'city_infected' && (
                    <EpidemicStep
                        mark="hit"
                        name={t('Hit')}
                        text={hitText(hit.data, events, map, rules)}
                    />
                )}
                <EpidemicStep
                    mark="reshuffle"
                    name={t('Reshuffle')}
                    text={
                        onTop === undefined
                            ? undefined
                            : tc(
                                  ':count card on top|:count cards on top',
                                  onTop,
                              )
                    }
                    isNext={!isShuffled}
                />
            </ol>
        </SlipContent>
    );
}

function hitText(
    {
        cityId,
        fever,
        pieces,
        isProtected,
    }: Extract<MatchEvent, { type: 'city_infected' }>['data'],
    events: MatchEvent[],
    map: Table['map'],
    rules: Table['rules'],
): string {
    const city = cardName(cityId, map);

    if (isProtected) {
        return t(':city: protected', { city });
    }

    if (
        events.some(
            (event) =>
                event.type === 'outbreak' && event.data.cityId === cityId,
        )
    ) {
        return t(':city: filled to :count, then outbreak', {
            city,
            count: rules.piecesPerCity,
        });
    }

    return pieces === 0
        ? t(':city: :fever is gone', { city, fever: feverName(fever) })
        : `${city}: ${pieces} ${feverName(fever)}`;
}

function EpidemicStep({
    mark,
    name,
    text,
    isNext = false,
}: {
    mark: keyof typeof STEP_MARKS;
    name: string;
    text?: string;
    isNext?: boolean;
}) {
    const Icon = isNext ? Circle : Check;

    return (
        <li
            data-step={isNext ? 'next' : 'done'}
            className="flex items-center gap-1.5"
        >
            <svg
                viewBox="0 0 24 24"
                aria-hidden
                data-mark={mark}
                strokeWidth={2.4}
                className="size-4.5 shrink-0 overflow-visible fill-none stroke-current text-(--color-marker-outbreaks) forced-colors:text-[CanvasText]"
            >
                <path d={STEP_MARKS[mark]} />
            </svg>
            <Icon className="size-4 shrink-0" strokeWidth={3} aria-hidden />
            <span>
                <b className="font-semibold">{name}</b>
                {text !== undefined && `, ${text}`}
                <span className="sr-only">
                    {' '}
                    ({isNext ? t('comes next') : t('done')})
                </span>
            </span>
        </li>
    );
}

/** What the cards of this turn have done, and the button that turns the next one. */
export function SpreadSlip(props: PauseProps) {
    const { table, events } = props;
    const { match } = table;
    const isTurning = match.phase === 'infection-card';
    const isQuiet = match.quietNights > 0;
    const start = events.findLast((event) => event.type === 'spread_started');
    const total =
        start?.type === 'spread_started'
            ? start.data.cards
            : match.infectionRate;
    const since = isTurning ? 'spread_started' : 'cards_drawn';
    const lines = tell(
        events.slice(
            events.findLastIndex(({ type }) => type === since) +
                (isTurning ? 1 : 0),
        ),
        table,
    );

    return (
        <SlipContent
            title={
                isQuiet
                    ? t('No spread')
                    : t('The fevers spread to :count cities', { count: total })
            }
            buttons={
                <PauseButtons
                    {...props}
                    goOn={
                        isTurning
                            ? t('Turn card :number of :total', {
                                  number: total - match.infectionCardsLeft + 1,
                                  total,
                              })
                            : isQuiet
                              ? t('Go on')
                              : t('Go on to the spread')
                    }
                />
            }
        >
            {lines.length > 0 && (
                <ol className="grid gap-0.5">
                    {lines.map(({ sequence, text }) => (
                        <li key={sequence}>{text}</li>
                    ))}
                </ol>
            )}
        </SlipContent>
    );
}

export function QuestionSlip({
    table,
    events,
    sender,
}: Pick<PauseProps, 'table' | 'events' | 'sender'>) {
    const { match, map } = table;
    const { question } = match;
    const places = answers(match);

    if (question === null || places === null) {
        return null;
    }

    const { name } = match.seats[question.seat];
    const isShare = question.type === 'share';
    const reason = reasonText(lastAsked(events)?.data.why, table);

    return (
        <SlipContent
            title={
                question.type === 'share'
                    ? shareQuestion(
                          name,
                          cardName(question.action.card, map),
                          question.action.giver === question.seat,
                      )
                    : t(':name wants to move your pawn to :city', {
                          name,
                          city: cardName(question.action.cityId ?? '', map),
                      })
            }
            text={
                <>
                    {reason && `${reason} `}
                    {yesText(question, table)}{' '}
                    {t('If you say no, nothing is used.')}{' '}
                    {isRoom(match) && t('No answer is a no.')}
                </>
            }
            buttons={
                <>
                    <MoveButton
                        variant="white"
                        place={places.no}
                        sender={sender}
                    >
                        {isShare ? t('No') : t('No, stay')}
                    </MoveButton>
                    <MoveButton place={places.yes} sender={sender}>
                        {isShare ? t('Yes') : t('Yes, move me')}
                    </MoveButton>
                </>
            }
        />
    );
}

/** What happens to the pawn or the hand of the one who is asked. */
function yesText(question: Question, { match, map, rules }: Table): string {
    const { cityId, cards } = match.seats[match.seat];

    if (question.type !== 'share') {
        return t('Your pawn leaves :city.', { city: cardName(cityId, map) });
    }

    const { card, giver } = question.action;
    const city = cardName(card, map);

    if (giver === match.seat) {
        return tc(
            'You give away the :city card and have :count card left.|You give away the :city card and have :count cards left.',
            cards.length - 1,
            { city },
        );
    }

    const count = cards.length + 1;
    const got = tc(
        'You get the :city card and have :count card.|You get the :city card and have :count cards.',
        count,
        { city },
    );

    return count > rules.handLimit
        ? `${got} ${t('You then discard :count.', { count: count - rules.handLimit })}`
        : got;
}

function shareQuestion(name: string, city: string, isGift: boolean): string {
    return isGift
        ? t(':name wants to give you the :city card', { name, city })
        : t(':name asks for your :city card', { name, city });
}

/** The cards of the Forecast lie in a sheet. Folded, it leaves this button. */
export function ForecastSlip({
    onOpenSheet,
}: {
    onOpenSheet: (sheet: Sheet) => void;
}) {
    return (
        <SlipContent
            title={t('Forecast')}
            text={t('Lay back the infection cards before anything else.')}
            buttons={
                <SlipButton onClick={() => onOpenSheet({ kind: 'forecast' })}>
                    {t('Order the cards')}
                </SlipButton>
            }
        />
    );
}

export function DiscardSlip({
    table: { match, map, rules },
    cards,
    sender,
    onDiscard,
    onPick,
}: Pick<PauseProps, 'table' | 'sender' | 'onPick'> & {
    /** Those that are chosen in the hand. */
    cards: string[];
    onDiscard: () => void;
}) {
    const { length } = match.seats[match.seat].cards;
    const count = length - rules.handLimit;

    return (
        <SlipContent
            title={t(':count cards, the limit is :limit', {
                count: length,
                limit: rules.handLimit,
            })}
            text={
                <>
                    {t('Choose :count. :chosen chosen.', {
                        count,
                        chosen: cards.length,
                    })}{' '}
                    {t('Press the cards in your hand.')}
                    {cards.length > 0 && (
                        <p className="font-semibold">
                            {t('You throw away :cards.', {
                                cards: listed(
                                    cards.map((card) => cardName(card, map)),
                                ),
                            })}
                        </p>
                    )}
                </>
            }
            buttons={
                <>
                    <SlipButton
                        isBusy={sender.sending !== null}
                        isDisabled={cards.length !== count}
                        onClick={onDiscard}
                    >
                        {t('Discard')}
                    </SlipButton>
                    <PlayEventButton
                        variant="white"
                        match={match}
                        map={map}
                        isDisabled={sender.sending !== null}
                        onPick={onPick}
                    />
                </>
            }
        />
    );
}

/** What the match waits for from another person. It has no answer to give, but the cards of a Forecast can be seen. */
export function WaitingSlip({
    table,
    events,
    onOpenSheet,
}: Pick<PauseProps, 'table' | 'events'> & {
    onOpenSheet: (sheet: Sheet) => void;
}) {
    const { match, rules } = table;
    const kind = match.clock?.kind;
    const asked = lastAsked(events);
    const { cards } = match.seats[match.seatToAct];

    return (
        <SlipContent
            title={waitingTitle(match)}
            text={
                kind === 'answer' ? (
                    <>
                        {asked && `${tellAsOne([asked], table)} `}
                        {t('No answer is a no.')}
                    </>
                ) : kind === 'discard' ? (
                    t(':count cards, the limit is :limit', {
                        count: cards.length,
                        limit: rules.handLimit,
                    })
                ) : kind === 'event' ? (
                    t('They can play an event now.')
                ) : undefined
            }
            buttons={
                kind === 'forecast' && (
                    <SlipButton
                        variant="white"
                        onClick={() => onOpenSheet({ kind: 'forecast' })}
                    >
                        {t('See the cards')}
                    </SlipButton>
                )
            }
        />
    );
}

/** What each person has to know when a match in a room begins. The match does not wait for it. */
export function BeginSlip({
    table: { match, map, rules },
    events,
    onBegin = () => {},
}: Pick<PauseProps, 'table' | 'events'> & { onBegin?: () => void }) {
    const { role } = match.seats[match.seat];
    const start = events.find((event) => event.type === 'game_started');

    return (
        <SlipContent
            title={t('You are the :role', { role: roleName(role) })}
            buttons={
                <SlipButton onClick={onBegin}>{t('To the table')}</SlipButton>
            }
        >
            <CardDrawing
                name={role}
                map={map}
                className="float-end ms-2 size-16 rounded-piece"
            />
            <div className="space-y-1">
                {abilitiesOf(role).map(({ text }) => (
                    <p key={text}>{text}</p>
                ))}
                {start?.type === 'game_started' && (
                    <p>
                        {start.data.startingSeat === match.seat
                            ? t(
                                  'You start, with the city card that has the most people.',
                              )
                            : t(
                                  ':name starts, with the city card that has the most people.',
                                  {
                                      name: match.seats[start.data.startingSeat]
                                          .name,
                                  },
                              )}
                    </p>
                )}
                <p>
                    {t(':count Epidemic cards are in the match.', {
                        count: rules.epidemicCards,
                    })}
                </p>
            </div>
        </SlipContent>
    );
}

/** Why the team lost, before the result. */
export function LossSlip({
    table,
    events,
    onShowAgain,
    onShowResult,
}: Pick<PauseProps, 'table' | 'events' | 'onShowAgain'> & {
    onShowResult: () => void;
}) {
    const loss = lossOf(events, table);

    return (
        <SlipContent
            title={loss?.title ?? t('The team lost')}
            text={loss?.reason}
            buttons={
                <>
                    <ResultButton onShowResult={onShowResult} />
                    <ShowAgainButton onShowAgain={onShowAgain} />
                </>
            }
        />
    );
}

/** On the board after the match. */
export function OverSlip({ onShowResult }: { onShowResult: () => void }) {
    return (
        <SlipContent
            title={t('The match is over')}
            buttons={<ResultButton onShowResult={onShowResult} />}
        />
    );
}

function ResultButton({ onShowResult }: { onShowResult: () => void }) {
    return (
        <SlipButton onClick={onShowResult}>{t('See the result')}</SlipButton>
    );
}
