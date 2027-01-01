import { isValidElement } from 'react';
import type { FocusEvent, FunctionComponent, ReactElement } from 'react';
import {
    afterEach,
    beforeAll,
    beforeEach,
    describe,
    expect,
    it,
    vi,
} from 'vite-plus/test';
import { setLocaleFrom } from '@/lib/i18n';
import { Actions } from '../components/actions';
import { Announcements } from '../components/announcements';
import { Hand } from '../components/hand';
import { RESULT_TITLE_ID, Result } from '../components/result';
import { Seats } from '../components/seats';
import { Sheets } from '../components/sheets';
import { MESSAGE_ACTION_ID, Slip } from '../components/slip';
import { SLIP_TITLE_ID } from '../components/slip-frame';
import { STATUS_TITLE_ID } from '../components/status-line';
import { Table as TableOfMatch } from '../components/table';
import { Turn } from '../components/turn';
import { WorldMap } from '../components/world-map';
import { draw, leave, server } from '../fakes.test-helper';
import {
    cardsToTakeOut,
    cures,
    discards,
    placeOf,
    trades,
    treatments,
    waysTo,
} from '../lib/choices';
import { EVENT_PAUSE } from '../lib/moment';
import { BOARD } from '../lib/map-view';
import { event, saved } from '../lib/saved.test-helper';
import type { Match, MatchEvent, Table } from '../types';
import ShowMatch from './match';

vi.mock('react', async (importOriginal) => ({
    ...(await importOriginal<typeof import('react')>()),
    ...(await import('../fakes.test-helper')).hooks,
}));
vi.mock(
    '@inertiajs/react',
    async () => (await import('../fakes.test-helper')).inertia,
);
vi.mock('@/hooks/use-arrival', () => ({ useArrival: () => {} }));
vi.mock('../components/use-map-view', () => ({
    useCoveredHeight: () => 0,
    useMapView: () => ({ isWhole: true, toggle: () => {} }),
}));

let table: Table;
let page: unknown;

/** Runs the page as React does, but not the parts that it is made of. What it gives them is in `part`. */
function render() {
    draw(runPage);
}

function runPage() {
    const { type, props } = ShowMatch(table) as ReactElement<
        Table,
        FunctionComponent<Table>
    >;

    page = type(props);
}

type Found = ReactElement<Record<string, unknown>>;

function findBy(
    at: unknown,
    isIt: (element: Found) => boolean,
): Found | undefined {
    if (Array.isArray(at)) {
        for (const one of at) {
            const found = findBy(one, isIt);

            if (found !== undefined) {
                return found;
            }
        }

        return undefined;
    }

    return !isValidElement<Record<string, unknown>>(at)
        ? undefined
        : isIt(at)
          ? at
          : findBy(Object.values(at.props), isIt);
}

const find = (at: unknown, type: unknown) =>
    findBy(at, (element) => element.type === type);

/** What a part of the page gets. Undefined when it is not there. */
function given<Props>(type: FunctionComponent<Props>): Props | undefined {
    return find(page, type)?.props as Props | undefined;
}

const part = <Props>(type: FunctionComponent<Props>) => given(type)!;
const slip = () => part(Slip);
const sheets = () => part(Sheets);

/** A press, and the page that it leads to. */
function press(run: () => void) {
    run();
    render();
}

/** Lets time pass, a little at a time, as a page that is drawn again after every change. */
async function wait(milliseconds: number) {
    for (let passed = 0; passed < milliseconds; passed += 100) {
        await vi.advanceTimersByTimeAsync(100);
        render();
    }
}

function start(name: string, changes: Partial<Match> = {}) {
    table = saved(name, changes);
    render();
}

const next = (match: Match, changes: Partial<Match> = {}): Match => ({
    ...match,
    version: match.version + 1,
    events: [],
    ...changes,
});

const over = saved('over-the-limit').match;
const forecast = saved('forecast-of-three').match;
/** Before the Forecast is played. */
const before: Table = saved('forecast-of-three', {
    version: forecast.version - 1,
    forecast: null,
    legalActions: [
        {
            kind: 'play_event',
            event: 'forecast',
            pawn: null,
            cityId: null,
            movedFrom: null,
        },
    ],
    seats: forecast.seats.map((seat) => ({ ...seat, cards: ['forecast'] })),
});
/** Over the hand limit, with an event that asks for a city. */
const withEvents = {
    legalActions: [
        ...saved('turn-of-bot').match.legalActions.filter(
            ({ kind }) => kind === 'play_event',
        ),
        ...over.legalActions.filter(({ kind }) => kind === 'discard'),
    ],
};

beforeAll(() =>
    setLocaleFrom({ locale: 'en', translations: { locale: 'en', texts: {} } }),
);

beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('Element', class {});
    vi.stubGlobal('HTMLElement', class {});
    vi.stubGlobal('document', {
        hidden: false,
        activeElement: null,
        addEventListener: () => {},
        removeEventListener: () => {},
        querySelector: () => null,
        querySelectorAll: () => [],
        getElementById: () => null,
    });
});

afterEach(() => {
    leave();
    vi.unstubAllGlobals();
    vi.useRealTimers();
});

describe("the clock in a bot's turn", () => {
    it('stops for good at that pause when an event is begun', async () => {
        start('turn-of-bot');
        await wait(EVENT_PAUSE - 1_000);
        press(() =>
            slip().onPick({ kind: 'event', event: 'airlift', cityId: null }),
        );
        press(() => slip().onClose());
        await wait(EVENT_PAUSE * 2);

        expect(server.requests).toEqual([]);
        expect(slip().hasPressedWait).toBe(true);
    });

    it('stands still while a message shows, and goes on when that is gone', async () => {
        start('turn-of-bot');
        server.replies.push({ status: 422 }, table.match);
        press(() => slip().onSend(placeOf(table.match, 'go_on')!));
        await wait(EVENT_PAUSE * 2);
        expect(slip().message).toBe('rejected');
        expect(server.requests).toHaveLength(2);

        server.replies.push(next(table.match, { legalActions: [] }));
        press(() => slip().onDismiss());
        await wait(EVENT_PAUSE + 200);
        expect(server.requests).toHaveLength(3);
    });

    it('stands still while a sheet is open, and goes on when that is closed', async () => {
        start('turn-of-bot');
        press(() => part(Seats).onOpen(1));
        await wait(EVENT_PAUSE * 2);
        expect(server.requests).toEqual([]);

        server.replies.push(next(table.match, { legalActions: [] }));
        press(() => sheets().onClose());
        await wait(EVENT_PAUSE + 200);
        expect(server.requests).toHaveLength(1);
    });
});

describe('over the hand limit', () => {
    const [first, second] = discards(over).map(({ id }) => id);

    it('"Discard" throws the cards that were pressed', async () => {
        start('over-the-limit');
        server.replies.push(next(over, { legalActions: [] }));
        press(() => part(Hand).onPress(first));
        press(() => part(Hand).onPress(second));
        press(() => part(Hand).onPress(first));
        expect(slip().cards).toEqual([second]);

        press(() => slip().onDiscard());
        await wait(100);
        expect(server.requests).toEqual([
            { version: over.version, action: discards(over)[1].place },
        ]);
    });

    it('the cards that are left stay chosen when one of them fails, and "Try again" sends those', async () => {
        const one = next(over, {
            legalActions: over.legalActions.filter(
                (action) => action.kind !== 'discard' || action.card !== first,
            ),
        });

        start('over-the-limit');
        press(() => part(Hand).onPress(first));
        press(() => part(Hand).onPress(second));
        server.replies.push(one, 'offline', one);
        press(() => slip().onDiscard());
        await wait(100);
        expect(slip()).toMatchObject({ message: 'not_sent', cards: [second] });
        expect(part(Hand).chosen).toEqual([second]);

        server.replies.push(next(one, { legalActions: [] }));
        press(() => slip().onTryAgain());
        await wait(100);
        expect(server.requests.slice(3)).toEqual([
            {
                version: one.version,
                action: discards(one).find(({ id }) => id === second)!.place,
            },
        ]);
        expect(part(Hand).chosen).toEqual([]);
    });

    it('no card is chosen from the start, also when it was chosen for a cure before', async () => {
        start('six-cards-for-cure');

        const { match } = table;

        press(() => part(Actions).onPick('cure'));
        server.replies.push(
            {
                status: 409,
                match: next(match, {
                    legalActions: slip().cards.map((card) => ({
                        kind: 'discard',
                        card,
                    })),
                }),
            },
            'offline',
        );
        press(() => slip().onSend(placeOf(match, 'pass')!));
        await wait(100);

        expect(slip()).toMatchObject({ kind: 'discard', cards: [] });
    });

    it.each([
        ['one city', ['riga']],
        ['several cities', ['riga', 'prague']],
        ['no city', []],
    ])('a press on the map near %s keeps the chosen cards', (_, cities) => {
        start('over-the-limit');
        press(() => part(Hand).onPress(first));
        press(() => part(WorldMap).onPress(cities));

        expect(slip().cards).toEqual([first]);
        expect(slip().kind).toBe('discard');
    });

    it('a press near several cities keeps the pawn of Airlift, and asks which city', () => {
        const airlift = {
            kind: 'event',
            event: 'airlift',
            cityId: null,
            pawn: null,
        } as const;

        start('over-the-limit', withEvents);
        press(() => slip().onPick(airlift));
        press(() => part(WorldMap).onPress(['riga', 'prague']));
        expect(slip().kind).toBe('cities');

        press(() => slip().onPressCity('riga'));
        expect(slip()).toMatchObject({
            kind: 'event',
            picked: { ...airlift, cityId: 'riga' },
        });
    });

    it('a press on the map does not let go of an event that asks for no city yet', () => {
        const airlift = {
            kind: 'event',
            event: 'airlift',
            cityId: null,
        } as const;

        start('over-the-limit', withEvents);
        press(() => slip().onPick(airlift));
        press(() => part(WorldMap).onPress(['riga', 'prague']));
        press(() => part(WorldMap).onPress(['riga']));

        expect(slip()).toMatchObject({ kind: 'event', picked: airlift });
    });
});

describe('a card in the hand', () => {
    it('pays for the way that shows, also when no way was chosen', () => {
        // With no other way anywhere, the flight of the role is the first one.
        start('operations-expert', {
            legalActions: saved('operations-expert').match.legalActions.filter(
                (action) =>
                    action.kind === 'move' && action.way === 'station-flight',
            ),
        });

        const { match, map } = table;
        const [cityId, options] = map.cities.flatMap(({ id }) => {
            const first = waysTo(match, id).at(0);

            return first?.options ? [[id, first.options] as const] : [];
        })[0];
        const card = options.find(({ id }) => id !== cityId)!.id;

        press(() => part(WorldMap).onPress([cityId]));
        press(() => part(Hand).onPress(card));

        expect(slip().picked).toMatchObject({ kind: 'city', cityId });
        expect(slip().choice).toBe(card);
    });
});

describe("the Dispatcher's chosen pawn", () => {
    it('has its marks on the board while its city is picked', () => {
        start('dispatcher');

        const { match } = table;
        const [move] = match.legalActions.flatMap((action) =>
            action.kind === 'move' && action.pawn !== null ? [action] : [],
        );
        const pawn = move.pawn!;

        press(() => part(Actions).onPick('role'));
        press(() => slip().onPick({ kind: 'role', pawn }));

        const marks = part(WorldMap).marks;

        press(() => part(WorldMap).onPress([move.cityId]));

        expect(part(WorldMap).marks).toEqual(marks);

        press(() =>
            slip().onPick({
                kind: 'cities',
                cityIds: [move.cityId],
                before: { kind: 'city', cityId: move.cityId, pawn },
            }),
        );

        expect(part(WorldMap).marks).toEqual(marks);
    });
});

describe('a Forecast', () => {
    it('has the cards of the answer, in the order that the person then gives them', async () => {
        table = before;
        render();
        expect(sheets().sheet).toBeNull();

        server.replies.push(forecast);
        press(() => part(Hand).onPress('forecast'));
        press(() => slip().onSend(0));
        await wait(100);
        expect(sheets().sheet).toEqual({ kind: 'forecast' });
        expect(sheets().order).toEqual(forecast.forecast);

        const turned = forecast.forecast!.toReversed();

        await wait(500);
        server.replies.push(next(forecast, { forecast: null }));
        press(() => sheets().onOrder(turned));
        press(() => sheets().onSend(0, sheets().order));
        await wait(100);
        expect(server.requests.at(-1)).toMatchObject({ cards: turned });
    });

    it('is there with its cards after the back button', () => {
        table = before;
        server.remembered = { match: forecast, events: [] };
        render();

        expect(sheets().sheet).toEqual({ kind: 'forecast' });
        expect(sheets().order).toEqual(forecast.forecast);
    });

    it('does not open again after the back button when it is laid back', () => {
        server.remembered = {
            match: next(forecast, { forecast: null, legalActions: [] }),
            events: [],
        };
        start('forecast-of-three');

        expect(sheets().sheet).toBeNull();
    });
});

describe('a failure while a sheet is open', () => {
    it('shows in the sheet of the Forecast and keeps the order, also when that is closed', async () => {
        const turned = forecast.forecast!.toReversed();

        start('forecast-of-three');
        press(() => sheets().onOrder(turned));
        server.replies.push('offline', forecast);
        press(() => sheets().onSend(0, turned));
        await wait(100);
        expect(sheets()).toMatchObject({
            sheet: { kind: 'forecast' },
            message: 'not_sent',
            order: turned,
        });
        // Under the sheet nobody can see, hear or press it.
        expect(slip().message).toBeNull();

        press(() => sheets().onClose());
        expect(slip()).toMatchObject({ kind: 'forecast', message: 'not_sent' });

        server.replies.push(next(forecast, { legalActions: [] }));
        press(() => slip().onTryAgain());
        await wait(100);
        expect(server.requests.at(-1)).toMatchObject({ cards: turned });
    });

    it('is gone when the order is changed, since "Try again" would send the old one', async () => {
        start('forecast-of-three');
        server.replies.push('offline', forecast);
        press(() => sheets().onSend(0, sheets().order));
        await wait(100);
        press(() => sheets().onOrder(forecast.forecast!.toReversed()));

        expect(sheets().message).toBeNull();
    });

    it('keeps the card for Resilient Population, also when the sheet is closed', async () => {
        start('epidemic-in-turn-of-bot');
        press(() =>
            slip().onPick({
                kind: 'event',
                event: 'resilient-population',
                cityId: null,
            }),
        );

        const [card] = table.match.infectionDiscard;
        const place = table.match.legalActions.findIndex(
            (action) => action.kind === 'play_event' && action.cityId === card,
        );

        press(() => sheets().onChoose(card));
        server.replies.push('offline', table.match);
        press(() => sheets().onSend(place));
        await wait(100);
        expect(sheets()).toMatchObject({ message: 'not_sent', choice: card });

        press(() => sheets().onClose());
        press(() => slip().onOpenSheet({ kind: 'resilient-population' }));
        expect(sheets()).toMatchObject({ message: 'not_sent', choice: card });
    });
});

/** Everything that shows as chosen: on the slip, in the sheets and in the hand. */
const shown = () => ({
    picked: given(Slip)?.picked,
    choice: given(Slip)?.choice,
    cards: given(Slip)?.cards,
    order: sheets().order,
    inSheet: sheets().choice,
    inHand: part(Hand).chosen,
});

describe('while a move is being sent', () => {
    const at = (name: string) => saved(name).match;
    const row =
        (name: Parameters<Parameters<typeof Actions>[0]['onPick']>[0]) => () =>
            part(Actions).onPick(name);
    const choose = (id: string) => () => slip().onChoose(id);
    const card = (id: string) => () => part(Hand).onPress(id);
    const map =
        (...cities: string[]) =>
        () =>
            part(WorldMap).onPress(cities);
    const send = () => slip().onSend(0);
    const [take, other] = cardsToTakeOut(at('epidemic-in-turn-of-bot'));
    const [fever, otherFever] = treatments(at('six-cards-for-cure'));
    const [station, otherStation] = at('six-stations').stations;
    const { gives } = trades(at('researcher'));
    const [trade, otherTrade] = gives.map(({ to }) => String(to[0].place));
    const [cure] = cures(at('six-cards-for-cure'));
    const [thrown, otherThrown] = discards(over);
    const near = {
        kind: 'city',
        cityId: at('dispatcher').legalActions.flatMap((action) =>
            action.kind === 'move' &&
            waysTo(at('dispatcher'), action.cityId).length > 1
                ? [action.cityId]
                : [],
        )[0],
        pawn: null,
    } as const;
    const airlift = {
        kind: 'event',
        event: 'airlift',
        pawn: null,
        cityId: 'perth',
    } as const;

    it.each<[string, string, (() => void)[], () => void, () => void]>([
        [
            'the order of the Forecast',
            'forecast-of-three',
            [],
            () => sheets().onSend(0, sheets().order),
            () => sheets().onOrder(sheets().order.toReversed()),
        ],
        [
            'the card for Resilient Population',
            'epidemic-in-turn-of-bot',
            [
                () => part(Hand).onPress('resilient-population'),
                () => sheets().onChoose(take.id),
            ],
            () => sheets().onSend(take.place),
            () => sheets().onChoose(other.id),
        ],
        [
            'the fever',
            'six-cards-for-cure',
            [row('treat'), choose(fever.fever)],
            send,
            choose(otherFever.fever),
        ],
        [
            'the way',
            'dispatcher',
            [() => part(WorldMap).onPress([near.cityId])],
            send,
            () =>
                slip().onPick({
                    ...near,
                    way: waysTo(at('dispatcher'), near.cityId)[1].way,
                }),
        ],
        [
            'the card that pays, in the field',
            'operations-expert',
            [row('role'), map('cebu'), choose('riga')],
            send,
            choose('goteborg'),
        ],
        [
            'the card that pays, in the hand',
            'operations-expert',
            [row('role'), map('cebu'), card('riga')],
            send,
            card('goteborg'),
        ],
        [
            'the station, in the field',
            'six-stations',
            [row('build'), choose(station)],
            send,
            choose(otherStation),
        ],
        [
            'the station, on the map',
            'six-stations',
            [row('build'), map(station)],
            send,
            map(otherStation),
        ],
        [
            'the trade',
            'researcher',
            [row('share'), choose(trade)],
            send,
            choose(otherTrade),
        ],
        [
            'the cards for a cure',
            'six-cards-for-cure',
            [row('cure')],
            send,
            card(cure.cards[0]),
        ],
        [
            'the cards for the discard',
            'over-the-limit',
            [card(thrown.id)],
            () => slip().onDiscard(),
            card(otherThrown.id),
        ],
        [
            'the city of an event',
            'stored-event',
            [() => part(Turn).onPick(airlift)],
            send,
            map('cebu'),
        ],
        [
            'what is picked, with a press near several cities',
            'operations-expert',
            [row('role'), map('cebu')],
            send,
            map('perth', 'hanoi'),
        ],
        [
            'what is picked, with the cross',
            'operations-expert',
            [row('role'), map('cebu')],
            send,
            () => slip().onClose(),
        ],
    ])(
        '%s cannot change, and "Try again" sends what shows',
        async (_, name, choices, sendIt, change) => {
            start(name);
            choices.forEach(press);

            const chosen = shown();

            server.replies.push('offline', table.match);
            press(sendIt);
            press(change);
            expect(shown()).toEqual(chosen);

            await wait(100);
            expect(sheets().message).toBe('not_sent');
            expect(shown()).toEqual(chosen);

            server.replies.push(next(table.match, { legalActions: [] }));
            press(() => sheets().onTryAgain());
            await wait(100);
            expect(server.requests).toHaveLength(3);
            expect(server.requests[2]).toEqual(server.requests[0]);
        },
    );
});

describe('a press on a city while an event has one', () => {
    const airlift = { kind: 'event', event: 'airlift', pawn: null } as const;

    it('moves the pawn of Airlift there, from "Which city?" and from the map', () => {
        start('stored-event');
        press(() => part(Turn).onPick({ ...airlift, cityId: null }));
        press(() => part(WorldMap).onPress(['riga']));
        press(() => part(WorldMap).onPress(['cebu', 'hanoi']));
        press(() => slip().onPressCity('hanoi'));
        expect(slip()).toMatchObject({
            kind: 'event',
            picked: { ...airlift, cityId: 'hanoi' },
        });
        expect(part(WorldMap).picked).toMatchObject({ cityId: 'hanoi' });

        press(() => part(WorldMap).onPress(['perth']));
        expect(slip().picked).toEqual({ ...airlift, cityId: 'perth' });
        expect(part(WorldMap).picked).toMatchObject({ cityId: 'perth' });
    });

    it('moves the flight of the Operations Expert there', () => {
        start('operations-expert');
        press(() => part(Actions).onPick('role'));
        press(() => part(WorldMap).onPress(['cebu']));
        press(() => part(WorldMap).onPress(['perth', 'dublin']));
        press(() => slip().onPressCity('dublin'));

        expect(slip()).toMatchObject({
            kind: 'city',
            picked: { cityId: 'dublin' },
        });
    });

    it('moves the station of Government Grant there, and asks again which one moves', () => {
        const grant = { kind: 'event', event: 'government-grant' } as const;
        const [station] = saved('six-stations').match.stations;

        start('six-stations');
        press(() => part(Turn).onPick({ ...grant, cityId: 'cebu' }));
        press(() => part(WorldMap).onPress([station]));
        expect(slip()).toMatchObject({
            picked: { ...grant, cityId: 'cebu' },
            choice: station,
        });

        press(() => part(WorldMap).onPress(['dublin', 'riga']));
        press(() => slip().onPressCity('dublin'));
        expect(slip()).toMatchObject({
            picked: { ...grant, cityId: 'dublin' },
            choice: null,
        });
    });
});

describe('the focus', () => {
    /** Lets every element with these selectors show, and keeps which of them got the focus. */
    function watchFocus(...shows: string[]): string[] {
        const focused: string[] = [];
        const elements = new Map(
            shows.map((selector) => [
                selector,
                Object.assign(new HTMLElement(), {
                    isConnected: true,
                    getClientRects: () => [{}],
                    focus: () => focused.push(selector),
                }),
            ]),
        );

        Object.assign(document, {
            getElementById: (id: string) => elements.get(`#${id}`) ?? null,
            querySelectorAll: (selector: string) =>
                elements.has(selector) ? [elements.get(selector)] : [],
        });

        return focused;
    }

    const wayOn = `#${MESSAGE_ACTION_ID}`;
    const status = `#${STATUS_TITLE_ID}`;

    it('goes to the way on after a failure, and after "OK" to what can be done next', async () => {
        start('draw');

        const focused = watchFocus(wayOn, status);

        server.replies.push({ status: 422 }, table.match);
        press(() => part(Turn).onDraw());
        await wait(100);
        expect(focused).toEqual([wayOn]);

        press(() => slip().onDismiss());
        expect(focused).toEqual([wayOn, status]);
    });

    it('goes to the title of the slip, and not to "Take back"', async () => {
        start('start');

        const title = `#${SLIP_TITLE_ID}`;
        const focused: string[] = [];
        const element = (name: string) =>
            Object.assign(new HTMLElement(), {
                isConnected: true,
                getClientRects: () => [{}],
                focus: () => focused.push(name),
            });
        const [takeBack, heading] = [element('take back'), element(title)];

        Object.assign(document, {
            getElementById: () => null,
            // A hand of eight: of what comes after a move, only these two show.
            querySelectorAll: (selector: string) =>
                selector === title
                    ? [heading]
                    : selector.startsWith('[data-turn] button') &&
                        !selector.includes(':not([data-take-back])')
                      ? [takeBack]
                      : [],
        });
        server.replies.push(
            next(table.match, {
                phase: 'actions',
                seats: over.seats,
                legalActions: [...over.legalActions, { kind: 'take_back' }],
            }),
        );
        press(() => sheets().onSend(0));
        await wait(100);
        expect(focused).toEqual([title]);
    });

    it('goes to the way on when a sheet with a failure closes', async () => {
        start('forecast-of-three');
        server.replies.push('offline', table.match);
        press(() => sheets().onSend(0, sheets().order));
        await wait(100);

        const focused = watchFocus(wayOn, status);

        press(() => sheets().onClose());
        sheets().onCloseAutoFocus({ preventDefault: () => {} } as Event);
        expect(focused).toEqual([wayOn]);
    });
});

describe('a failure on the slip', () => {
    const [first, second] = cures(saved('six-cards-for-cure').match)[0].chosen;

    it.each([
        ['a card is put down', () => part(Hand).onPress(first)],
        ['a card is taken up', () => part(Hand).onPress(second)],
        ['something else is chosen', () => slip().onChoose(second)],
        ['the slip is closed', () => slip().onClose()],
        ['another action is picked', () => part(Actions).onPick('treat')],
        ['a city is picked', () => part(WorldMap).onPress(['riga'])],
    ])('is gone when %s', async (_, change) => {
        start('six-cards-for-cure');
        press(() => part(Actions).onPick('cure'));
        press(() => part(Hand).onPress(first));
        server.replies.push('offline', table.match);
        press(() => slip().onSend(placeOf(table.match, 'pass')!));
        await wait(100);
        expect(slip().message).toBe('not_sent');

        press(change);

        // Closing the cure leaves no slip at all.
        expect(given(Slip)?.message ?? null).toBeNull();
    });
});

it('lets go of what is picked for the draw, since "Try again" would not send that', async () => {
    start('stored-event', {
        phase: 'draw',
        legalActions: [
            ...saved('stored-event').match.legalActions.filter(
                ({ kind }) => kind === 'play_event',
            ),
            { kind: 'go_on' },
        ],
    });
    press(() =>
        part(Turn).onPick({
            kind: 'event',
            event: 'airlift',
            pawn: null,
            cityId: 'perth',
        }),
    );
    server.replies.push('offline', table.match);
    press(() => part(Turn).onDraw());
    await wait(100);

    expect(slip()).toMatchObject({ message: 'not_sent', picked: null });
});

it.each([404, 419])(
    'nothing counts and nothing is sent after %i, whatever is pressed then',
    async (status) => {
        start('turn-of-bot');

        const { match } = table;

        server.replies.push({ status });
        press(() => slip().onSend(placeOf(match, 'go_on')!));
        await wait(100);

        const { message } = slip();

        expect(message).toBe(status === 404 ? 'not_found' : 'expired');

        press(() => part(WorldMap).onPress(['riga']));
        press(() => slip().onClose());
        await wait(EVENT_PAUSE * 2);
        press(() => slip().onSend(placeOf(match, 'go_on')!));
        press(() => slip().onTryAgain());
        await wait(100);

        expect(slip().message).toBe(message);
        expect(server.requests).toHaveLength(1);
    },
);

describe('"Show protected cities"', () => {
    const marks = () => new Set(part(WorldMap).marks.values());
    const show = () => {
        press(() => part(Seats).onOpen(0));
        press(() => sheets().onShowProtected());
    };

    it('closes the sheet and hides every other mark, until the next press', () => {
        start('start');
        press(() => part(Actions).onPick('move'));
        show();
        expect(sheets().sheet).toBeNull();
        expect([...part(WorldMap).marks]).toEqual(
            ['goteborg', 'helsinki', 'reykjavik', 'rotterdam'].map((id) => [
                id,
                'protected',
            ]),
        );

        press(() => pressTable());
        expect(marks()).toEqual(new Set(['free', 'card']));
    });

    it('hides what is picked, and gives it back', () => {
        start('start');
        press(() => pressCities(['helsinki']));
        show();
        expect(part(WorldMap)).toMatchObject({ picked: null, isShaded: false });

        press(() => pressTable());
        expect(part(WorldMap).picked?.cityId).toBe('helsinki');
    });

    it('ends with a new position', async () => {
        start('start');
        show();
        server.replies.push(next(table.match));
        press(() => sheets().onSend(0));
        await wait(100);
        expect(marks()).toEqual(new Set(['free', 'card']));
    });

    const pressCities = (cityIds: string[]) => part(WorldMap).onPress(cityIds);
    /** A press on a button of the table, which does what it does too. */
    const pressTable = () => {
        const target = Object.assign(new Element(), { closest: () => ({}) });

        given(TableOfMatch)!.onClick!({
            target,
            currentTarget: { contains: () => true },
        } as never);
    };
});

describe('"Take back"', () => {
    const back = (match: Match) => ({
        version: match.version,
        action: placeOf(match, 'take_back')!,
    });

    it('in the checklist lets go of what is picked, since "Try again" would not send that', async () => {
        start('two-actions');
        press(() => part(Actions).onPick('move'));
        press(() => part(Turn).onPick({ kind: 'stop' }));
        server.replies.push('offline', table.match);
        press(() => part(Turn).onTakeBack());
        await wait(100);

        expect(server.requests[0]).toEqual(back(table.match));
        expect(slip()).toMatchObject({ picked: null, message: 'not_sent' });

        server.replies.push(saved('taken-back').match);
        press(() => slip().onTryAgain());
        await wait(100);
        expect(server.requests[2]).toEqual(back(table.match));
    });

    it('in the sheet leaves the sheet open, for the action before it', async () => {
        const one = next(saved('taken-back').match, {
            version: saved('two-actions').match.version + 1,
        });

        start('two-actions');
        press(() => part(Turn).onOpenSince());
        server.replies.push(one);
        press(() => sheets().onTakeBack());
        await wait(500);
        expect(sheets()).toMatchObject({
            sheet: { kind: 'since' },
            table: { match: { taken: one.taken } },
        });

        server.replies.push(next(one, { taken: [], legalActions: [] }));
        press(() => sheets().onTakeBack());
        await wait(100);
        expect(server.requests).toEqual([back(table.match), back(one)]);
    });
});

it('"End actions and draw" on the slip ends the actions and draws', async () => {
    start('scientist');

    const { match } = table;
    const ended = next(match, {
        phase: 'draw',
        legalActions: [{ kind: 'go_on' }],
    });

    server.replies.push(ended, next(ended, { legalActions: [] }));
    press(() => part(Actions).onPick('cure'));
    press(() => slip().onPick({ kind: 'stop' }));
    press(() => slip().onStop());
    await wait(100);

    expect(server.requests).toEqual([
        { version: match.version, action: placeOf(match, 'pass') },
        { version: ended.version, action: 0 },
    ]);
});

it('chooses the cards of the first cure, from the row and from the slip with the actions', () => {
    const { chosen } = cures(saved('six-cards-for-cure').match)[0];

    start('six-cards-for-cure');
    press(() => part(Actions).onPick('cure'));
    expect(slip().cards).toEqual(chosen);

    press(() => slip().onPick({ kind: 'actions' }));
    expect(slip().cards).toEqual([]);

    press(() => slip().onPick({ kind: 'cure' }));
    expect(slip().cards).toEqual(chosen);
});

it('the map learns what an answer brought, and not what a lost one did', async () => {
    start('turn-of-bot');

    const { match } = table;
    const first = next(match);
    const send = async (...replies: typeof server.replies) => {
        server.replies.push(...replies);
        press(() => slip().onSend(placeOf(match, 'go_on')!));
        // Longer than what counts as the second press of a double one.
        await wait(600);
    };

    expect(part(WorldMap).news).toBeNull();

    await send(first);
    expect(part(WorldMap).news).toEqual({ before: match, events: [] });

    await send('offline', next(first));
    expect(part(WorldMap).table.match.version).toBe(match.version + 2);
    expect(part(WorldMap).news).toBeNull();
});

describe('"Show again"', () => {
    const { match: chained } = saved('chain-of-outbreaks');
    /** The position before the card that made the chain. */
    const calm: Table = saved('chain-of-outbreaks', {
        version: chained.version - 1,
        pieces: { krakow: { glass: 3 }, prague: { glass: 3 } },
        outbreaks: 0,
        infectionDiscard: chained.infectionDiscard.slice(0, -1),
        infectionDeckCount: chained.infectionDeckCount + 1,
        events: [],
    });
    let isReduced: boolean;

    beforeEach(() => {
        isReduced = false;
        vi.stubGlobal('matchMedia', () => ({ matches: isReduced }));
    });

    async function turnCard(changes: Partial<Match> = {}) {
        table = calm;
        render();
        server.replies.push({ ...chained, ...changes });
        press(() => slip().onSend(placeOf(calm.match, 'go_on')!));
        await wait(600);
    }

    it('in the slip plays the chain on the map once more, and sends nothing', async () => {
        await turnCard();
        expect(part(WorldMap).replays).toBe(0);

        press(() => slip().onShowAgain!());

        expect(part(WorldMap).replays).toBe(1);
        expect(part(WorldMap).table.match).toEqual(chained);
        expect(server.requests).toHaveLength(1);
    });

    it('in the sheet closes that first', async () => {
        await turnCard();
        press(() => part(Turn).onOpenSince());
        press(() => sheets().onShowAgain!());

        expect(sheets().sheet).toBeNull();
        expect(part(WorldMap).replays).toBe(1);
    });

    it('holds back a step that comes by itself, until it has played', async () => {
        const only = { legalActions: [{ kind: 'go_on' as const }] };

        await turnCard(only);
        press(() => slip().onShowAgain!());
        press(() => part(WorldMap).onPlay('again'));
        await wait(10_000);
        expect(server.requests).toHaveLength(1);

        server.replies.push(next(chained, { legalActions: [] }));
        press(() => part(WorldMap).onPlay(null));
        // A second, and 900 ms for each of the two outbreaks.
        await wait(2_900);
        expect(server.requests).toHaveLength(2);
    });

    it('leaves the clock alone while the chain plays for the first time', async () => {
        await turnCard({ legalActions: [{ kind: 'go_on' }] });
        server.replies.push(next(chained, { legalActions: [] }));
        press(() => part(WorldMap).onPlay('news'));
        await wait(1_900);
        expect(server.requests).toHaveLength(1);

        await wait(600);
        expect(server.requests).toHaveLength(2);
    });

    it('is not there with less motion', async () => {
        isReduced = true;
        await turnCard();

        expect(slip().onShowAgain).toBeUndefined();
        expect(sheets().onShowAgain).toBeUndefined();
    });

    it('is not there when the page was loaded after the chain, or the events do not add up', async () => {
        start('chain-of-outbreaks');
        expect(slip().onShowAgain).toBeUndefined();
        leave();

        await turnCard({ infectionDeckCount: 9 });
        expect(slip().onShowAgain).toBeUndefined();
    });

    it('is gone after an answer without an outbreak', async () => {
        await turnCard();
        server.replies.push(next(chained));
        press(() => slip().onSend(placeOf(chained, 'go_on')!));
        await wait(600);

        expect(slip().onShowAgain).toBeUndefined();
    });
});

describe('the end of a match', () => {
    const TOKENS: Record<string, string> = {
        '--time-move': '320ms',
        '--time-settle': '420ms',
        '--time-moment': '1200ms',
        '--ease-settle': 'ease-out',
    };
    const title = `#${RESULT_TITLE_ID}`;
    const glass = { glass: 3 };
    const calm = { krakow: glass, perth: { moss: 1 } };
    const infected = event('city_infected', {
        cityId: 'krakow',
        fever: 'glass',
        pieces: 0,
        epidemic: false,
        isProtected: false,
    });
    const outbreak = event('outbreak', {
        cityId: 'krakow',
        fever: 'glass',
        number: 1,
        infected: ['riga'],
        waiting: [],
        protected: [],
    });
    const won = [
        event('cure_found', { seat: 0, fever: 'glass', cards: [] }),
        event('match_won', { seat: 0, fever: 'glass' }),
    ];
    const lost = [
        event('match_lost', { reason: 'outbreaks', cityId: 'krakow' }),
    ];
    let scale: number;
    let isReduced: boolean;
    /** What the page listens to, by the name of the event. */
    let listeners: Record<string, Set<(event: object) => void>>;
    let focused: string[];
    let result: ReactElement<{
        ref: { current: unknown };
        onClickCapture: (event: object) => void;
    }> | null;
    const [onBoard, onResult] = [{ name: 'board' }, { name: 'result' }];

    beforeEach(() => {
        scale = 0.75;
        isReduced = false;
        listeners = {};
        focused = [];
        result = null;
        vi.stubGlobal('matchMedia', () => ({
            matches: isReduced,
            addEventListener: () => {},
            removeEventListener: () => {},
        }));
        vi.stubGlobal(
            'Image',
            class {
                decode = () => new Promise(() => {});
            },
        );
        vi.stubGlobal('getComputedStyle', () => ({
            getPropertyValue: (name: string) => TOKENS[name],
        }));
        vi.stubGlobal('requestAnimationFrame', (run: () => void) =>
            setTimeout(run, 16),
        );
        vi.stubGlobal('cancelAnimationFrame', clearTimeout);
        Object.assign(document, {
            addEventListener: (type: string, listener: () => void) =>
                (listeners[type] ??= new Set()).add(listener),
            removeEventListener: (type: string, listener: () => void) =>
                listeners[type]?.delete(listener),
            // Also before the result is there, so that a focus that comes too soon is seen.
            querySelectorAll: (selector: string) =>
                selector === title ? [titleWith(RESULT_TITLE_ID)] : [],
            getElementById: titleWith,
        });
    });

    function titleWith(id: string) {
        const element = Object.assign(new HTMLElement(), {
            id,
            isConnected: true,
            getClientRects: () => [{}],
            closest: () => null,
            focus: () => {
                focused.push(`#${id}`);
                Object.assign(document, { activeElement: element });
            },
        });

        return element;
    }

    /** Runs the page with its map, which tells what it plays, and its result. Of the board only its element is there. */
    function renderAll() {
        draw(() => {
            runPage();

            const map = WorldMap({
                ...part(WorldMap),
                view: {
                    scroller: { current: null },
                    scale,
                    part: BOARD,
                    space: { above: 0, below: 0 },
                    isScrollable: true,
                    arePlacesInUse: true,
                } as unknown as Parameters<typeof WorldMap>[0]['view'],
            });
            const svg = findBy(map, ({ props }) => 'data-map' in props)!;

            (svg.props.ref as { current: unknown }).current = {
                querySelectorAll: () => [],
            };

            const open = given(Result);

            if (open !== undefined) {
                result = Result(open) as typeof result;
                result!.props.ref.current = {
                    contains: (target: unknown) => target === onResult,
                };
            }
        });
    }

    async function pass(milliseconds: number) {
        for (let passed = 0; passed < milliseconds; passed += 50) {
            await vi.advanceTimersByTimeAsync(50);
            renderAll();
        }
    }

    /** The last answer of a match: what happened in it, after a press or by itself. */
    async function end(
        events: MatchEvent[],
        {
            isOwnPress = true,
            isFocusInSlip = false,
        }: { isOwnPress?: boolean; isFocusInSlip?: boolean } = {},
    ) {
        const hasChain = events.includes(outbreak);
        const isWon = events.includes(won[0]);
        const over = saved(isWon ? 'won' : 'lost-by-outbreaks').match;
        const counts = {
            pieces: calm,
            outbreaks: 0,
            cured: over.cured.slice(0, 3),
            infectionDiscard: [],
            infectionDeckCount: 20,
        };

        table = saved('chain-of-outbreaks', {
            ...counts,
            id: over.id,
            seats: over.seats,
            version: over.version - 1,
            events: [],
            legalActions: [{ kind: 'go_on' }],
        });
        renderAll();

        if (isFocusInSlip) {
            const body = {};

            // The browser moves the focus to the body when what has it goes away.
            Object.assign(document, { body, activeElement: body });
            part(TableOfMatch).onFocusCapture!({
                target: {
                    get isConnected() {
                        return given(Slip) !== undefined;
                    },
                    closest: () => null,
                },
            } as unknown as FocusEvent<HTMLDivElement>);
        }

        server.replies.push({
            ...over,
            ...counts,
            cured: over.cured,
            ...(hasChain && {
                pieces: { ...calm, riga: { glass: 1 } },
                outbreaks: 1,
                infectionDiscard: ['krakow'],
                infectionDeckCount: 19,
            }),
            events: events.map((one, index) => ({
                ...one,
                sequence: 1_000 + index,
            })),
        });

        if (isOwnPress) {
            slip().onSend(0);
            await pass(50);
        } else {
            await pass(1_000);
        }

        expect(server.requests).toHaveLength(1);
    }

    const isResultOpen = () => given(Result) !== undefined;
    /** Tells it as the browser does. Gives whether something kept the browser from its own part. */
    function happen(type: string, target: object = onBoard): boolean {
        const event = {
            target,
            preventDefault: vi.fn(),
            stopPropagation: vi.fn(),
        };

        [...(listeners[type] ?? [])].forEach((listener) => listener(event));

        if (type === 'click' && target === onResult) {
            result!.props.onClickCapture(event);
            expect(event.stopPropagation).toHaveBeenCalledTimes(
                event.preventDefault.mock.calls.length,
            );
        }

        renderAll();

        return event.preventDefault.mock.calls.length > 0;
    }

    const pressAnywhere = () => happen('pointerdown');

    it('shows the result of a win when the pieces have turned pale, and says it at once', async () => {
        await end(won);
        expect(isResultOpen()).toBe(false);
        expect(given(Slip)).toBeUndefined();
        expect(part(Announcements).announcements.at(-1)!.text).toContain(
            'All four cures were found',
        );

        await pass(1_200);
        expect(isResultOpen()).toBe(true);
    });

    it('gives the result the focus after an own win, once it is there', async () => {
        await end(won);
        expect(focused).toEqual([]);

        await pass(1_200);
        expect(focused).toEqual([title]);

        await pass(1_000);
        expect(focused).toEqual([title]);
    });

    it('leaves the focus after a win that came by itself', async () => {
        await end(won, { isOwnPress: false });
        await pass(1_500);

        expect(isResultOpen()).toBe(true);
        expect(focused).toEqual([]);
    });

    it('plays the chain before the last cure, and then shows the result', async () => {
        await end([infected, outbreak, ...won]);
        await pass(1_000);
        expect(isResultOpen()).toBe(false);

        await pass(1_200);
        expect(isResultOpen()).toBe(true);
    });

    it.each([
        ['in the chain', 300],
        ['in the last cure', 1_000],
    ])(
        'shows the result of a win at once after a press %s',
        async (_, time) => {
            await end([infected, outbreak, ...won]);
            await pass(time);
            expect(isResultOpen()).toBe(false);

            pressAnywhere();
            expect(isResultOpen()).toBe(true);
            expect(focused).toEqual([title]);
        },
    );

    describe('a press', () => {
        it.each([
            ['let go at once', 50],
            ['held for a second', 1_000],
        ])(
            'on the board that brings the result does not press what comes under the finger, %s',
            async (_, held) => {
                await end(won);
                happen('pointerdown');
                expect(isResultOpen()).toBe(true);

                await pass(held);
                happen('pointerup');
                expect(happen('click', onResult)).toBe(true);

                // The next one is meant.
                happen('pointerdown', onResult);
                happen('pointerup', onResult);
                expect(happen('click', onResult)).toBe(false);
            },
        );

        it('that was held since before the map played does not press the result either', async () => {
            await end(won);
            await pass(1_200);
            happen('pointerup');

            expect(happen('click', onResult)).toBe(true);
        });

        it('that begins beside the open result does not press it', async () => {
            await end(won);
            await pass(1_200);
            happen('pointerdown');
            happen('pointerup', onResult);

            expect(happen('click', onResult)).toBe(true);
        });

        it.each([
            ['when the board has played', () => pass(1_200)],
            ['at once after a key', async () => void happen('keydown')],
        ])(
            'of the keyboard or a screen reader, without a pointer, works %s',
            async (_, finish) => {
                await end(won);
                await finish();

                expect(happen('click', onResult)).toBe(false);
            },
        );

        it('that brings the result leaves the focus on its title, and the next one moves it', async () => {
            await end(won);
            happen('pointerdown');
            expect(focused).toEqual([title]);
            // Else the browser would give the focus to what is pressed.
            expect(happen('mousedown')).toBe(true);

            happen('pointerup');
            happen('pointerdown');
            expect(happen('mousedown')).toBe(false);
        });

        it('takes the focus as always when the result did not get it', async () => {
            await end(won, { isOwnPress: false });
            happen('pointerdown');

            expect(isResultOpen()).toBe(true);
            expect(happen('mousedown')).toBe(false);
        });
    });

    it.each<[string, () => void, () => Promise<unknown>]>([
        ['when it has played', () => {}, () => pass(1_500)],
        ['after a press', () => {}, async () => pressAnywhere()],
        ['with less motion', () => (isReduced = true), async () => {}],
    ])(
        'gives the result the focus that a slip had when another wins, %s',
        async (_, change, finish) => {
            change();
            await end(won, { isOwnPress: false, isFocusInSlip: true });
            await finish();

            expect(isResultOpen()).toBe(true);
            expect(focused.at(-1)).toBe(title);
        },
    );

    it('does not show the result for a moment when the map zooms', async () => {
        await end([infected, outbreak, ...won]);
        scale = 0.3;
        renderAll();

        expect(isResultOpen()).toBe(false);
        // The focus would have gone to it.
        expect(focused).toEqual([]);
    });

    it.each<[string, () => void]>([
        ['with less motion', () => (isReduced = true)],
        ['in a hidden tab', () => Object.assign(document, { hidden: true })],
    ])('shows the result at once %s', async (_, change) => {
        change();
        await end([infected, outbreak, ...won]);

        expect(isResultOpen()).toBe(true);
        expect(focused).toEqual([title]);
    });

    it('shows the result at once when the page is loaded after it', () => {
        table = saved('won');
        render();

        expect(isResultOpen()).toBe(true);
    });

    it.each([
        ['when the chain has played', () => pass(1_000)],
        ['after a press', async () => pressAnywhere()],
    ])(
        'tells a loss at once, and the lamp and the map go to the city %s',
        async (_, finish) => {
            await end([infected, outbreak, ...lost]);
            expect(slip().kind).toBe('loss');
            expect(part(TableOfMatch).lamp).toBeNull();
            expect(part(WorldMap).picked).toBeNull();

            await finish();
            expect(part(TableOfMatch).lamp?.target).toBe('city-krakow');
            expect(part(WorldMap).picked?.cityId).toBe('krakow');
        },
    );

    it('leaves the lamp of a loss on its city while the chain is shown again', async () => {
        await end([infected, outbreak, ...lost]);
        await pass(1_000);
        slip().onShowAgain!();
        renderAll();

        expect(part(TableOfMatch).lamp?.target).toBe('city-krakow');
    });
});
