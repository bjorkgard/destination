import { isValidElement } from 'react';
import type { FunctionComponent, ReactElement } from 'react';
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
import { Hand } from '../components/hand';
import { Seats } from '../components/seats';
import { Sheets } from '../components/sheets';
import { Slip } from '../components/slip';
import { WorldMap } from '../components/world-map';
import { draw, leave, server } from '../fakes.test-helper';
import { cures, discards, placeOf } from '../lib/choices';
import { EVENT_PAUSE } from '../lib/moment';
import { saved } from '../lib/saved.test-helper';
import type { Match, Table } from '../types';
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
vi.mock('@/hooks/use-focus-fallback', () => ({
    openSheetHeading: () => null,
    useFocusFallback: () => ({}),
}));
vi.mock('../components/use-map-view', () => ({
    useCoveredHeight: () => 0,
    useMapView: () => ({ isWhole: true, toggle: () => {} }),
}));

let table: Table;
let page: unknown;

/** Runs the page as React does, but not the parts that it is made of. What it gives them is in `part`. */
function render() {
    page = draw(() => {
        const { type, props } = ShowMatch(table) as ReactElement<
            Table,
            FunctionComponent<Table>
        >;

        return type(props);
    });
}

function find(at: unknown, type: unknown): ReactElement | undefined {
    if (Array.isArray(at)) {
        for (const one of at) {
            const found = find(one, type);

            if (found !== undefined) {
                return found;
            }
        }

        return undefined;
    }

    return !isValidElement(at)
        ? undefined
        : at.type === type
          ? at
          : find(Object.values(at.props as object), type);
}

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
        expect(slip().isHeld).toBe(true);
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

describe('a failure on the slip', () => {
    const [first, second] = cures(saved('six-cards-for-cure').match)[0].chosen;

    it.each([
        ['a card is put down', () => part(Hand).onPress(first)],
        ['a card is taken up', () => part(Hand).onPress(second)],
        ['something else is chosen', () => slip().onChoose(second)],
        ['the slip is closed', () => slip().onClose()],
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
