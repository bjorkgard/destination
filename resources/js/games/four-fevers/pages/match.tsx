import { Head } from '@inertiajs/react';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import type { ComponentProps, MouseEvent } from 'react';
import { useAnnouncements } from '@/hooks/use-announcements';
import { useArrival } from '@/hooks/use-arrival';
import { openSheetHeading, useFocusFallback } from '@/hooks/use-focus-fallback';
import { useSecondsLeft } from '@/hooks/use-seconds-left';
import { t, tc } from '@/lib/i18n';
import { LAST_SECONDS } from '@/lib/lamp';
import { isMotionReduced } from '@/lib/motion';
import { Actions } from '../components/actions';
import { Announcements } from '../components/announcements';
import { COACH_TEXT_ID, Coach } from '../components/coach';
import { Hand } from '../components/hand';
import { RESULT_TITLE_ID, Result } from '../components/result';
import { Seats } from '../components/seats';
import { Sheets } from '../components/sheets';
import type { Sheet } from '../components/sheets';
import { MESSAGE_ACTION_ID, Slip } from '../components/slip';
import { tradeOptions } from '../components/slip-choices';
import { SLIP_TITLE_ID } from '../components/slip-frame';
import { StateOfWorld } from '../components/state-of-world';
import { STATUS_TITLE_ID, StatusLine } from '../components/status-line';
import { Table } from '../components/table';
import { Tools } from '../components/tools';
import { Turn } from '../components/turn';
import { useCoveredHeight, useMapView } from '../components/use-map-view';
import type { Playing } from '../components/use-map-moves';
import { WorldMap } from '../components/world-map';
import type { PickedCity } from '../components/world-map';
import { stagesOf } from '../lib/chain';
import {
    answers,
    cityMarks,
    cures,
    discards,
    placeOf,
    playableEvents,
    waysTo,
} from '../lib/choices';
import type { RowName } from '../lib/choices';
import { cityGoals, pressCity } from '../lib/goals';
import {
    expectedPlace,
    guideStep,
    pointerSelector,
    scriptedAnswer,
} from '../lib/guide';
import type { GuideScript } from '../lib/guide';
import { protectedCities } from '../lib/facts';
import { tableMoment } from '../lib/moment';
import type { Picked } from '../lib/moment';
import { isEventCard } from '../lib/names';
import { NOTHING, cardsLeft, choicesInRoom, forecastOrder } from '../lib/picks';
import type { Choices } from '../lib/picks';
import { hasOwnTime, hasPressedWait, isRoom } from '../lib/room-match';
import type { Match, Table as TableProps } from '../types';
import {
    TAKE_SEAT,
    useClock,
    useIsTabHidden,
    useMatch,
    useTimeNews,
} from '../use-match';
import type { Message, News } from '../use-match';

/** Everything that lies on the table. A press beside it lets go of what is picked. */
const OBJECTS = 'button, a, label, select, [data-board], [data-part]';

/** Marks what the guide waits for. */
const POINTER_ATTRIBUTE = 'data-guide-pointer';

/** After the person's own move the focus goes to the first of these that shows: what can be done next. */
const NEXT = [
    `#${RESULT_TITLE_ID}`,
    '[data-rows] button:not([aria-disabled])',
    '[data-turn] button:not([data-since]):not([data-take-back])',
    `#${SLIP_TITLE_ID}`,
    `#${STATUS_TITLE_ID}`,
];

export default function ShowMatch(table: TableProps) {
    return <MatchTable key={table.match.id} {...table} />;
}

/** The page of a match, which the guide also uses: it then plays its script and sends nothing. */
export function MatchTable({
    match: loaded,
    map,
    rules,
    guide,
}: TableProps & {
    guide?: {
        script: GuideScript;
        /** Whether it was started again on this page, which dropped the focus. */
        isRestarted: boolean;
        onRestart: () => void;
    };
}) {
    /** In the guide: the version whose text to read is ended, the step whose hint shows, and how many hints there have been. */
    const [coach, setCoach] = useState({
        readVersion: 0,
        hintStep: 0,
        hints: 0,
    });
    const [ending, setEnding] = useState<'new' | 'result' | 'board'>('new');
    /** What is to get the focus: the first of these selectors and elements that shows. */
    const [focusOn, setFocusOn] = useState<(string | Element | null)[]>(
        guide === undefined ? [] : [`#${COACH_TEXT_ID}`],
    );
    /** What it was when it last got that. */
    const focusedOn = useRef(guide?.isRestarted ? null : focusOn);
    /** Until the next press or position, the map has these marks and no others. */
    const [isShowingProtected, setIsShowingProtected] = useState(false);
    const [slipPaper, setSlipPaper] = useState<HTMLElement | null>(null);
    /** What the focus goes back to after the slip, and after the open sheet. */
    const slipOpener = useRef<Element | null>(null);
    const sheetOpener = useRef<Element | null>(null);
    const covered = useCoveredHeight(slipPaper);
    const isTabHidden = useIsTabHidden();
    const { announcements, announce } = useAnnouncements();
    const play = useMatch(
        { match: loaded, map, rules },
        {
            announce,
            onShown: handleShown,
            onShownInRoom: handleShownInRoom,
            script:
                guide &&
                ((now, place) => answerFromScript(guide.script, now, place)),
        },
    );
    const { match, events, sending, message } = play;
    const step =
        guide === undefined ? null : guideStep(match, coach.readVersion);
    const expected =
        guide === undefined
            ? null
            : expectedPlace(guide.script, match, coach.readVersion);
    // From the position that shows, which after the back button is not the one that was loaded.
    const [sheet, setSheet] = useState(() => sheetAfter(match, null));
    /** Set by `change`, and by a new position. */
    const [{ picked, cards, choice, order }, setChoices] = useState<Choices>({
        ...NOTHING,
        order: forecastOrder(match),
    });
    /** Whether the slip about the match that begins is put away. */
    const [hasBegun, setHasBegun] = useState(false);
    /** What the map has told that it plays, and for which position. */
    const [told, setTold] = useState<{ version: number; playing: Playing }>();
    /** How many times "Show again" was pressed. */
    const [replays, setReplays] = useState(0);
    const seconds = useSecondsLeft(play.deadline);
    const isOwnTime = hasOwnTime(match);

    useTimeNews(seconds, match.clock?.endsAt ?? null, isOwnTime, announce);
    /** Under an open sheet nobody can see, hear or press the message, so it lies in that. */
    const slipMessage = sheet === null ? message : null;
    const messageHandlers = {
        onTryAgain: play.tryAgain,
        onCheck: play.checkTable,
        onDismiss: () => {
            play.dismiss();
            setFocusOn([...NEXT]);
        },
        onAskNow: play.askNow,
        isAsking: play.isAsking,
        onTakeSeat: play.takeSeat,
        isTakingSeat: sending === TAKE_SEAT,
    };
    const table = { match, map, rules };
    const own = match.seats[match.seat];
    /** Until the map has told it, a position with news counts as one that plays, so that what waits never shows first. */
    const playing =
        told?.version === match.version
            ? told.playing
            : play.news && ('news' as const);
    const { slip, isResultOpen, isResultWaiting, lamp, goesOn } = tableMoment({
        match,
        events,
        latest: play.news?.events,
        picked,
        pause: play.pause,
        isSheetOpen: sheet !== null,
        isMovePending: sending !== null,
        hasMessage: message !== null,
        isTabHidden,
        isPlaying: playing === 'news',
        isShownAgain: playing === 'again',
        ending,
        hasBegun,
        isLastSeconds: isOwnTime && seconds !== null && seconds <= LAST_SECONDS,
    });
    /** For the open slip or sheet: the person's own time, or that of whom the slip waits for. */
    const time = isOwnTime || slip === 'waiting' ? seconds : null;
    // Nothing in the guide goes on before its text is read.
    const secondsLeft = useClock(guide ? null : goesOn, match.version, {
        onEnd: () => {
            const place = placeOf(match, 'go_on');

            if (place !== null) {
                play.send(place);
            }
        },
        onLastSeconds: (seconds) =>
            announce(tc(':count second left.|:count seconds left.', seconds)),
    });
    const isDown = (lamp?.isDown ?? false) && !isShowingProtected;
    const goals = cityGoals(match, picked);
    const chosenCity = picked?.kind === 'cities' ? picked.before : picked;
    /** While a city is picked for another player's pawn, the marks are still those of that pawn. */
    const pawnMarks =
        chosenCity?.kind === 'city' && chosenCity.pawn !== null
            ? cityGoals(match, { kind: 'role', pawn: chosenCity.pawn })
            : null;
    const onMap = cityOnMap();
    const view = useMapView(
        map,
        own.cityId,
        // The board never moves to another player's move, except to show what ended the match.
        onMap === null ||
            (picked === null &&
                match.activeSeat !== match.seat &&
                slip !== 'loss')
            ? null
            : { cityId: onMap.cityId, fromId: onMap.from },
        covered,
    );
    /** What a press on a card puts down and takes up, while cards are chosen. Null while none are. */
    const choosable =
        slip === 'discard'
            ? discards(match).map(({ id }) => id)
            : slip === 'cure'
              ? cures(match).flatMap((cure) => cure.cards)
              : null;
    const chosen =
        choosable !== null
            ? cards
            : picked?.kind === 'city'
              ? [choice ?? picked.cityId]
              : picked?.kind === 'event'
                ? [picked.event]
                : [];

    /** The city that is lit with the gold ring: the picked one, or the one that the lamp stands on. */
    function cityOnMap(): PickedCity | null {
        const lit = lamp?.target.startsWith('city-')
            ? lamp.target.slice('city-'.length)
            : null;

        switch (picked?.kind) {
            case 'city':
                return {
                    cityId: picked.cityId,
                    from:
                        waysTo(match, picked.cityId, picked.pawn).length > 0
                            ? match.seats[picked.pawn ?? match.seat].cityId
                            : null,
                };
            case 'event':
                // A station that has to move is asked for on the map too.
                return picked.cityId === null ||
                    (choice === null && goals?.has(picked.cityId) === false)
                    ? null
                    : {
                          cityId: picked.cityId,
                          from:
                              picked.event === 'airlift'
                                  ? match.seats[picked.pawn ?? match.seat]
                                        .cityId
                                  : choice,
                      };
            case 'build':
                // The stations keep their marks until one of them is chosen.
                return goals !== null && choice === null
                    ? null
                    : { cityId: own.cityId, from: choice };
            default:
                return lit === null ? null : { cityId: lit, from: null };
        }
    }

    /** Any other move than the one that the guide waits for shows what to do instead. */
    function answerFromScript(
        script: GuideScript,
        now: Match,
        place: number | null,
    ): Match | null {
        const next = scriptedAnswer(script, now, coach.readVersion, place);

        if (next === null && place !== null) {
            setCoach((earlier) => ({
                ...earlier,
                hintStep: guideStep(now, earlier.readVersion),
                hints: earlier.hints + 1,
            }));
        }

        return next;
    }

    /** Ends a step of the guide that is only a text. */
    function readOn() {
        play.advance(() => {
            setCoach((earlier) => ({
                ...earlier,
                readVersion: match.version,
            }));
            setFocusOn([`#${COACH_TEXT_ID}`]);
        });
    }

    function handleShown(next: Match, isOwnPress: boolean) {
        setIsShowingProtected(false);
        setChoices((earlier) => ({
            ...NOTHING,
            cards: cardsLeft(earlier, next),
            order: next.forecast ?? [],
        }));
        setSheet((earlier) => sheetAfter(next, earlier));

        if (isOwnPress) {
            setFocusOn(
                // Between the two presses of one step there is nothing new to read.
                step === null || step === guideStep(next, coach.readVersion)
                    ? [...NEXT]
                    : [`#${COACH_TEXT_ID}`],
            );
        }
    }

    /** Others can change something at any time, so what the person is in the middle of stays when it still can. */
    function handleShownInRoom(
        next: Match,
        before: Match,
        { isMove, isOwnPress }: { isMove: boolean; isOwnPress: boolean },
    ) {
        setChoices((earlier) => choicesInRoom(earlier, before, next, isMove));
        setSheet((earlier) => sheetInRoom(next, earlier, isMove));

        if (isMove) {
            setIsShowingProtected(false);
        }

        if (isOwnPress) {
            setFocusOn([...NEXT]);
        }
    }

    // The target often appears in the same update, so the focus moves after it. The result of a win can come later.
    useEffect(() => {
        if (isResultWaiting || focusedOn.current === focusOn) {
            return;
        }

        focusedOn.current = focusOn;

        // The focus stays in an open sheet, and goes back when that closes.
        if (openSheetHeading() === null) {
            focusFirst(focusOn);
        }
    }, [focusOn, isResultWaiting]);

    useEffect(() => {
        if (isAboutPress(message)) {
            document.getElementById(MESSAGE_ACTION_ID)?.focus();
        }
    }, [message]);

    useArrival(() =>
        setFocusOn([`#${guide ? COACH_TEXT_ID : STATUS_TITLE_ID}`]),
    );

    // After every render, because what it marks comes and goes. React does not know the attribute, so it stays until then.
    useEffect(() => {
        const selector =
            guide === undefined
                ? ''
                : pointerSelector(match, expected, { sheet, picked, cards });

        if (selector === '') {
            return;
        }

        const marked = new Set<Element>();
        const mark = () =>
            document.querySelectorAll(selector).forEach((element) => {
                element.setAttribute(POINTER_ATTRIBUTE, '');
                marked.add(element);
            });

        mark();
        // A sheet that opens is only drawn after this.
        const frame = requestAnimationFrame(mark);

        return () => {
            cancelAnimationFrame(frame);
            marked.forEach((element) =>
                element.removeAttribute(POINTER_ATTRIBUTE),
            );
        };
    });

    // In a low window the list of actions scrolls. Only when it opens, so that the person can scroll it after that.
    useEffect(() => {
        if (picked !== null) {
            document
                .querySelector('[data-slip] [data-guide-pointer]')
                ?.scrollIntoView({ block: 'nearest' });
        }
    }, [picked]);

    const focusFallback = useFocusFallback(
        isResultOpen
            ? RESULT_TITLE_ID
            : slip !== null
              ? SLIP_TITLE_ID
              : STATUS_TITLE_ID,
        () => {
            // What had the focus went away for a win, so the result gets it when it comes.
            if (isResultWaiting) {
                setFocusOn([`#${RESULT_TITLE_ID}`]);
            }

            return null;
        },
    );

    /**
     * The only way to change a choice. Not while a move is being sent, and it takes a failure away, so that "Try again"
     * always sends what shows. False when nothing has changed.
     */
    function change(next: Partial<Choices>): boolean {
        if (sending !== null) {
            return false;
        }

        play.dismiss();
        setChoices((earlier) => ({ ...earlier, ...next }));

        return true;
    }

    function pick(next: Picked) {
        const isPicked = change({
            picked: next,
            // The first cure has its cards chosen from the start.
            cards: next.kind === 'cure' ? (cures(match)[0]?.chosen ?? []) : [],
            choice: null,
        });

        if (!isPicked) {
            return;
        }

        const { activeElement } = document;

        // From one choice to another the way back stays.
        if (!activeElement?.closest('[data-slip], [role="dialog"]')) {
            slipOpener.current = activeElement;
        }

        // Whoever has begun to play an event is not hurried.
        if (next.kind === 'event' || next.kind === 'events') {
            play.holdOn();
        }

        if (next.kind === 'event' && next.event === 'resilient-population') {
            openSheet({ kind: 'resilient-population' });
        }

        const isSameSlip =
            picked?.kind === 'city' &&
            next.kind === 'city' &&
            next.cityId === picked.cityId;

        if (!isSameSlip) {
            setFocusOn([`#${SLIP_TITLE_ID}`]);
            // On a low window the board may be out of sight.
            document
                .querySelector('[data-board]')
                ?.scrollIntoView({ block: 'nearest' });
        }
    }

    /** Lets go of what is picked. */
    function letGo() {
        if (picked !== null && change(NOTHING)) {
            setFocusOn([
                slipOpener.current,
                // The rows were not there while the slip was, so the pressed one is another element now.
                `[data-row="${picked.kind}"]`,
                `#${STATUS_TITLE_ID}`,
            ]);
        }
    }

    function pickCity(cityId: string) {
        const press = pressCity(match, picked, cityId);

        if (press === null) {
            return;
        }

        if ('choice' in press) {
            change({
                picked: picked?.kind === 'cities' ? picked.before : picked,
                choice: press.choice,
            });
        } else {
            pick(press.picked);
        }
    }

    function pressMap(cityIds: string[]) {
        // While something asks for a city, only those that can be chosen are meant.
        const meant = cityIds.filter(
            (id) => pressCity(match, picked, id) !== null,
        );

        if (meant.length === 1) {
            pickCity(meant[0]);
        } else if (meant.length > 1) {
            pick({
                kind: 'cities',
                cityIds: meant,
                before: picked?.kind === 'cities' ? picked.before : picked,
            });
        } else if (cityIds.length === 0) {
            letGo();
        }
    }

    /** For a move beside what is picked, which "Try again" would not send. */
    function dropPickAndSend(kind: 'go_on' | 'take_back') {
        const place = placeOf(match, kind);

        if (place !== null) {
            change(NOTHING);
            play.press(place);
        }
    }

    function pickRow(name: RowName) {
        // The row only says that a press on the map does it.
        if (name === 'move') {
            letGo();
        } else {
            pick({ kind: name });
        }
    }

    function pressCard(card: string) {
        if (choosable?.includes(card)) {
            change({
                cards: cards.includes(card)
                    ? cards.filter((one) => one !== card)
                    : [...cards, card],
            });
        } else if (payWith(card)) {
            return;
        } else if (isEventCard(card)) {
            if (playableEvents(match).includes(card)) {
                pressEvent(card);
            }
        } else if (choosable === null && goals === null) {
            pickCity(card);
        }
    }

    /** The slip can ask for a card of the hand: for the flight of a role, or to give away. */
    function payWith(card: string): boolean {
        if (picked?.kind === 'city') {
            const ways = waysTo(match, picked.cityId, picked.pawn);
            // The slip shows the first one until another is chosen.
            const way =
                ways.find((one) => one.way === picked.way) ?? ways.at(0);

            if (way?.options?.some(({ id }) => id === card)) {
                change({ choice: card });

                return true;
            }
        }

        if (picked?.kind === 'share') {
            const all = tradeOptions(table);
            const seat = all.find(
                ({ place }) => String(place) === choice,
            )?.seat;
            const trades = all.filter((trade) => trade.card === card);
            const trade =
                trades.find((one) => one.seat === seat) ?? trades.at(0);

            if (trade !== undefined) {
                change({ choice: String(trade.place) });

                return true;
            }
        }

        return false;
    }

    /** The lit card opens the slip that was folded, where the event can be played. */
    function pressEvent(event: Extract<Picked, { kind: 'event' }>['event']) {
        if (
            play.pause.foldedSeat !== null &&
            match.activeSeat !== match.seat &&
            !match.hasPassed
        ) {
            play.openSlip();
            setFocusOn([`#${SLIP_TITLE_ID}`]);
        } else {
            pick({ kind: 'event', event, cityId: null });
        }
    }

    function openSheet(next: Sheet) {
        sheetOpener.current = document.activeElement;
        setSheet(next);
    }

    function closeSheet() {
        setSheet(null);

        // The card is kept until it is played, so to close the sheet lets go of the event. Not after a failure.
        if (sheet?.kind === 'resilient-population' && message === null) {
            letGo();
        }
    }

    /** Back to what opened the sheet, unless a slip has the focus already or a sheet opened instead. */
    function leaveSheet(event: Event) {
        const { current: opener } = sheetOpener;

        event.preventDefault();

        if (
            document.activeElement?.closest('[data-slip]') == null &&
            openSheetHeading() === null
        ) {
            focusFirst([
                `#${MESSAGE_ACTION_ID}`,
                opener === document.body ? null : opener,
                ...NEXT,
            ]);
        }
    }

    const handleEscape = useEffectEvent((event: KeyboardEvent) => {
        // A sheet or a menu that closes has taken the key.
        if (event.key === 'Escape' && !event.defaultPrevented) {
            setIsShowingProtected(false);
            letGo();
        }
    });

    // Nothing has the focus after a press on the bare table, so the page listens for it all.
    useEffect(() => {
        const listener = (event: KeyboardEvent) => handleEscape(event);

        document.addEventListener('keydown', listener);

        return () => document.removeEventListener('keydown', listener);
    }, []);

    function showProtected() {
        setSheet(null);
        setIsShowingProtected(true);

        // Up close they could lie outside the picture.
        if (!view.isWhole) {
            view.toggle();
        }
    }

    function pressTable({ target, currentTarget }: MouseEvent<HTMLElement>) {
        setIsShowingProtected(false);

        // What lies above the table is not in it, though React tells of its presses too.
        if (
            target instanceof Element &&
            currentTarget.contains(target) &&
            target.closest(OBJECTS) === null
        ) {
            letGo();
        }
    }

    /** The marks on the map. Where the guide waits for a move, only the city to go to has one. */
    function mapMarks(): ComponentProps<typeof WorldMap>['marks'] {
        if (isShowingProtected) {
            return new Map(
                protectedCities(table).map((id) => [id, 'protected']),
            );
        }

        const action = expected === null ? null : match.legalActions[expected];

        return action?.kind === 'move'
            ? new Map([
                  // Something else is to be pressed first while anything is picked.
                  [action.cityId, picked === null ? 'guide' : 'free'],
              ])
            : (goals ?? pawnMarks ?? cityMarks(match));
    }

    const openSince = () => openSheet({ kind: 'since' });
    const showAgain = canShowAgain(play.news, match)
        ? () => {
              setSheet(null);
              setReplays((count) => count + 1);
          }
        : undefined;

    return (
        <>
            <Head title={guide ? t('How to play') : 'Four Fevers'} />
            {guide && step !== null && (
                <Coach
                    step={step}
                    hintNumber={coach.hintStep === step ? coach.hints : null}
                    isWaitingForMove={expected !== null}
                    onNext={readOn}
                    onRestart={guide.onRestart}
                />
            )}
            <Table
                lamp={lamp}
                onClick={pressTable}
                {...focusFallback}
                status={
                    <StatusLine
                        match={match}
                        rules={rules}
                        seconds={seconds}
                        onOpenSince={openSince}
                        onRestart={guide?.onRestart}
                        onLeave={
                            canLeave(match)
                                ? () => openSheet({ kind: 'leave' })
                                : undefined
                        }
                    />
                }
                seats={
                    <Seats
                        match={match}
                        map={map}
                        seconds={seconds}
                        onOpen={(seat) => openSheet({ kind: 'player', seat })}
                    />
                }
                board={
                    <WorldMap
                        table={table}
                        news={play.news}
                        replays={replays}
                        onPlay={(playing) =>
                            setTold({ version: match.version, playing })
                        }
                        view={view}
                        marks={mapMarks()}
                        picked={isShowingProtected ? null : onMap}
                        isShaded={isDown}
                        onPress={pressMap}
                        onOpen={(kind) => openSheet({ kind })}
                    />
                }
                world={
                    <StateOfWorld
                        match={match}
                        rules={rules}
                        isShaded={isDown}
                        isOnBoard={view.arePlacesInUse}
                        isWhole={view.isWhole}
                        onOpen={(kind) => openSheet({ kind })}
                    />
                }
                turn={
                    <Turn
                        match={match}
                        rules={rules}
                        picked={picked}
                        onPick={pick}
                        onDraw={() => dropPickAndSend('go_on')}
                        onTakeBack={() => dropPickAndSend('take_back')}
                        sending={sending}
                        onOpenSince={openSince}
                    />
                }
                actions={
                    <Actions table={table} picked={picked} onPick={pickRow} />
                }
                slip={
                    (slip !== null || slipMessage !== null) && (
                        <Slip
                            ref={setSlipPaper}
                            kind={slip}
                            table={table}
                            events={events}
                            picked={picked}
                            choice={choice}
                            cards={cards}
                            sending={sending}
                            message={slipMessage}
                            secondsLeft={secondsLeft}
                            time={time}
                            hasPressedWait={
                                isRoom(match)
                                    ? hasPressedWait(match)
                                    : play.pause.heldVersion === match.version
                            }
                            onSend={(place) => play.press(place)}
                            onDiscard={() => play.discard(cards)}
                            onStop={play.stopAndDraw}
                            onPick={pick}
                            onChoose={(next) => change({ choice: next })}
                            onPressCity={pickCity}
                            onClose={letGo}
                            onWait={isRoom(match) ? play.wait : play.holdOn}
                            onPass={play.pass}
                            onBegin={() => {
                                setHasBegun(true);
                                setFocusOn([...NEXT]);
                            }}
                            onFold={() => {
                                play.foldSlip();
                                setFocusOn([`#${STATUS_TITLE_ID}`]);
                            }}
                            onShowAgain={showAgain}
                            onOpenSheet={openSheet}
                            onShowResult={() => {
                                setEnding('result');
                                setFocusOn([`#${RESULT_TITLE_ID}`]);
                            }}
                            {...messageHandlers}
                        />
                    )
                }
                result={
                    isResultOpen && (
                        <Result
                            table={table}
                            events={events}
                            onSeeBoard={() => {
                                setEnding('board');
                                setFocusOn([`#${SLIP_TITLE_ID}`]);
                            }}
                        />
                    )
                }
                hand={
                    <Hand
                        table={table}
                        chosen={chosen}
                        isShaded={isDown}
                        onPress={pressCard}
                        onOpenRole={() =>
                            openSheet({ kind: 'player', seat: match.seat })
                        }
                    />
                }
                tools={
                    <Tools
                        isWholeMap={view.isWhole}
                        onToggleMap={view.toggle}
                        isShaded={isDown}
                        isSlipOpen={slip !== null || slipMessage !== null}
                        onOpenCities={() => openSheet({ kind: 'cities' })}
                    />
                }
            />
            <Sheets
                sheet={sheet}
                table={table}
                events={events}
                goals={goals}
                order={order}
                choice={choice}
                sending={sending}
                message={message}
                time={time}
                {...messageHandlers}
                onClose={closeSheet}
                onCloseAutoFocus={leaveSheet}
                onPressCity={(cityId) => {
                    setSheet(null);
                    pickCity(cityId);
                }}
                onOrder={(next) => {
                    if (change({ order: next })) {
                        play.showOrder(next);
                    }
                }}
                onChoose={(next) => change({ choice: next })}
                onSend={play.press}
                onTakeBack={() => dropPickAndSend('take_back')}
                onShowProtected={showProtected}
                onShowAgain={showAgain}
            />
            <Announcements announcements={announcements} />
        </>
    );
}

/** Whether the last answer has outbreaks that the map can play one by one. */
function canShowAgain(news: News | null, match: Match): boolean {
    return (
        news !== null &&
        stagesOf(news.before, news.events, match).length > 0 &&
        !isMotionReduced()
    );
}

/** A Forecast opens its sheet, and a question closes any other. */
function sheetAfter(next: Match, open: Sheet | null): Sheet | null {
    if (placeOf(next, 'order_forecast') !== null) {
        return { kind: 'forecast' };
    }

    return next.question !== null ||
        open?.kind === 'forecast' ||
        open?.kind === 'resilient-population'
        ? null
        : open;
}

/** The others in a room can be asked while this person reads something, so only what has ended or needs an answer closes a sheet. */
function sheetInRoom(
    next: Match,
    open: Sheet | null,
    isOwnMove: boolean,
): Sheet | null {
    if (placeOf(next, 'order_forecast') !== null) {
        return { kind: 'forecast' };
    }

    if (answers(next) !== null) {
        return null;
    }

    switch (open?.kind) {
        case 'forecast':
            return next.forecast === null ? null : open;
        case 'resilient-population':
            return !isOwnMove &&
                playableEvents(next).includes('resilient-population')
                ? open
                : null;
        case 'leave':
            return canLeave(next) ? open : null;
        default:
            return open;
    }
}

function canLeave(match: Match): boolean {
    return (
        isRoom(match) &&
        match.status === 'playing' &&
        !match.seats[match.seat].heldByBot
    );
}

/** Whether the message answers a press. What others or the clock have done must not take the focus. */
function isAboutPress(message: Message | null): boolean {
    return (
        message !== null &&
        typeof message !== 'object' &&
        message !== 'lost' &&
        message !== 'seat_held'
    );
}

function focusFirst(targets: (string | Element | null)[]) {
    targets
        .flatMap((target) =>
            typeof target === 'string'
                ? [...document.querySelectorAll(target)]
                : [target],
        )
        .find(
            (element): element is HTMLElement =>
                element instanceof HTMLElement &&
                element.isConnected &&
                element.getClientRects().length > 0,
        )
        ?.focus();
}
