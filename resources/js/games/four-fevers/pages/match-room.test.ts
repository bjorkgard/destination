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
import { PATIENCE } from '@/lib/live';
import { Announcements } from '../components/announcements';
import { Hand } from '../components/hand';
import { Seats } from '../components/seats';
import { Sheets } from '../components/sheets';
import { Slip } from '../components/slip';
import { StatusLine } from '../components/status-line';
import { Turn } from '../components/turn';
import { WorldMap } from '../components/world-map';
import { draw, leave, server } from '../fakes.test-helper';
import { answers, placeOf, trades } from '../lib/choices';
import { SENT_AT, inRoom, seenBy } from '../lib/room-match.test-helper';
import { event } from '../lib/saved.test-helper';
import { findAll } from '../rooms.test-helper';
import type { Match, MatchEvent, Table } from '../types';
import ShowMatch from './match';

const updates = vi.hoisted(() => ({
    isLost: false,
    askNow: vi.fn(),
    options: {} as {
        channel: string | null;
        version: number;
        isPaused: boolean;
        isTimeUp: boolean;
        request: () => Promise<Match | null>;
        onAnswer: (
            match: Match,
            isBack: boolean,
            isCatchingUp: boolean,
        ) => void;
    },
}));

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
vi.mock('@/hooks/use-updates', () => ({
    useUpdates: (options: typeof updates.options) => {
        updates.options = options;

        return {
            isLost: updates.isLost,
            isAsking: false,
            askNow: updates.askNow,
        };
    },
}));
vi.mock('../components/use-map-view', () => ({
    useCoveredHeight: () => 0,
    useMapView: () => ({ isWhole: true, toggle: () => {} }),
}));

let table: Table;
let page: unknown;
let focused: string[];

function render() {
    page = draw(() => {
        const { type, props } = ShowMatch(table) as ReactElement<
            Table,
            FunctionComponent<Table>
        >;

        return type(props);
    });
}

function given<Props>(type: FunctionComponent<Props>): Props | undefined {
    return findAll(page, (element) => element.type === type)[0]?.props as
        | Props
        | undefined;
}

const part = <Props>(type: FunctionComponent<Props>) => given(type)!;
const slip = () => part(Slip);
const sheets = () => part(Sheets);
const shown = () => part(Turn).match;
const said = () => part(Announcements).announcements.map(({ text }) => text);

function press(run: () => void) {
    run();
    render();
}

async function wait(milliseconds: number) {
    for (let passed = 0; passed < milliseconds; passed += 100) {
        await vi.advanceTimersByTimeAsync(100);
        render();
    }
}

function start(next: Table) {
    table = next;
    render();
}

/** The next position, with what happened in it. */
function after(
    match: Match,
    events: MatchEvent[] = [],
    changes: Partial<Match> = {},
): Match {
    return {
        ...match,
        version: match.version + 1,
        ...changes,
        events: events.map((one, index) => ({
            ...one,
            // More than any before: each version has room for its own.
            sequence: (match.version + 1) * 1_000 + index,
        })),
    };
}

/** A position that came by the live connection. */
function hear(match: Match, isBack = false) {
    press(() => updates.options.onAnswer(match, isBack, isBack));
}

const infected = (cityId: string) =>
    event('city_infected', {
        cityId,
        fever: 'glass',
        pieces: 1,
        epidemic: false,
        isProtected: false,
    });

const clock = (
    kind: NonNullable<Match['clock']>['kind'],
    seat: number | null,
    seconds: number,
) => ({
    kind,
    seat,
    endsAt: new Date(SENT_AT + seconds * 1000).toISOString(),
});

beforeAll(() =>
    setLocaleFrom({ locale: 'en', translations: { locale: 'en', texts: {} } }),
);

beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(SENT_AT);
    vi.stubGlobal('Element', class {});
    vi.stubGlobal('HTMLElement', class {});
    focused = [];
    vi.stubGlobal('document', {
        hidden: false,
        activeElement: null,
        addEventListener: () => {},
        removeEventListener: () => {},
        querySelector: () => null,
        querySelectorAll: (selector: string) => {
            focused.push(selector);

            return [];
        },
        getElementById: (id: string) => {
            focused.push(id);

            return null;
        },
    });
    updates.isLost = false;
    updates.askNow.mockReset();
});

afterEach(() => {
    leave();
    vi.unstubAllGlobals();
    vi.useRealTimers();
});

describe('the clock', () => {
    it.each([-1, 1])(
        'counts from the time of the server when the computer is %i hour wrong',
        async (hours) => {
            vi.setSystemTime(SENT_AT + hours * 3_600_000);
            start(inRoom('scientist', { clock: { seconds: 90 } }));
            await wait(10_000);

            expect(part(Seats).seconds).toBe(80);
            expect(part(StatusLine).seconds).toBe(80);
        },
    );

    it('is read out at 30 and 10 seconds, once each', async () => {
        start(inRoom('scientist', { clock: { seconds: 33 } }));
        await wait(5_000);
        expect(said()).toEqual(['30 seconds left.']);

        // The same clock, after a change that took nothing from it.
        hear(after(shown()));
        await wait(20_000);
        expect(said()).toEqual(['30 seconds left.', '10 seconds left.']);

        await wait(20_000);
        expect(said()).toHaveLength(2);
        expect(updates.options.isTimeUp).toBe(true);
    });

    it('of another is not read out, and shows on the slip only when the match waits for them', async () => {
        start(inRoom('turn-of-bot', { legalActions: [] }));
        await wait(100_000);
        expect(said()).toEqual([]);

        hear(
            after(shown(), [], {
                clock: clock('event', 1, 125),
                holders: [1],
            }),
        );
        expect(slip()).toMatchObject({ kind: 'waiting', time: 25 });
        expect(said()).toEqual(['Waiting for Ingrid.']);
    });

    it('is not the own any more after "Do not play"', async () => {
        const holder = inRoom('turn-of-bot', {
            holders: [0, 1],
            canWait: true,
            clock: { kind: 'pause', seat: null, seconds: 20 },
        });

        start(holder);
        expect(slip().time).toBe(20);
        server.replies.push(after(holder.match, [], { hasPassed: true }));
        press(() => slip().onPass!());
        await wait(15_000);

        expect(given(Slip)).toBeUndefined();
        expect(said()).toEqual([]);

        hear(after(shown(), [infected('riga')], { hasPassed: false }));
        expect(slip().kind).toBe('pause');
    });
});

describe('a position from others', () => {
    it('is followed on the channel of the match, from the version that shows', async () => {
        start(inRoom('scientist'));
        expect(updates.options).toMatchObject({
            channel: 'private-games.m',
            version: table.match.version,
            isPaused: false,
        });

        const next = after(table.match);

        server.replies.push(next);
        await expect(updates.options.request()).resolves.toEqual(next);
        expect(server.requests).toEqual([`${table.match.version}`]);

        hear(after(next, [], { status: 'finished' }));
        expect(updates.options.channel).toBeNull();
    });

    it('is ignored when it is older than the one that shows', () => {
        start(inRoom('scientist'));

        const newest = after(after(table.match), [infected('riga')]);

        hear(newest);
        hear(after(table.match, [infected('cebu')]));
        expect(shown().version).toBe(newest.version);
        expect(said()).toEqual(['Riga got 1 Glass.']);
    });

    it('waits while an own move is on its way, and is then only shown when it is newer', async () => {
        start(inRoom('scientist'));

        const { match } = table;
        const passed = event('passed', { seat: 0, actionsLeft: 4 });
        const own = after(match, [passed], { phase: 'draw' });
        const others = {
            ...after(own, [infected('riga')]),
            events: [
                ...own.events,
                { ...infected('riga'), sequence: own.events[0].sequence + 1 },
            ],
        };

        server.replies.push(own);
        press(() => slipSend(match));
        expect(updates.options.isPaused).toBe(true);
        hear(others);
        expect(shown().version).toBe(match.version);

        await wait(100);
        expect(shown().version).toBe(others.version);
        // The own move is not said again.
        expect(said()).toEqual([
            'You stopped with 4 actions left.',
            'Riga got 1 Glass.',
        ]);

        await wait(500);
        server.replies.push(after(others, [infected('cebu')]));
        press(() => slipSend(others));
        hear(others);
        await wait(100);
        expect(shown().version).toBe(others.version + 1);
    });

    it('plays its effects, but after a lost connection only the end position shows', () => {
        start(inRoom('scientist'));

        const { match } = table;
        const next = after(match, [infected('riga')]);

        hear(next);
        expect(part(WorldMap).news).toEqual({
            before: match,
            events: next.events,
        });

        hear(after(next, [infected('cebu'), infected('perth')]), true);
        expect(part(WorldMap).news).toBeNull();
        expect(said().at(-1)).toBe('Connected again. Your turn.');
        // What was missed can still be read.
        expect(sheets().events.slice(-2)).toMatchObject([
            { type: 'city_infected' },
            { type: 'city_infected' },
        ]);
    });

    it('leaves the focus, the picks and the open sheet when the choices are the same', () => {
        start(inRoom('researcher'));

        const [trade] = trades(table.match).gives;
        const place = String(trade.to[0].place);

        press(() => part(Turn).onPick({ kind: 'share' }));
        press(() => slip().onChoose(place));
        press(() => part(Seats).onOpen(1));
        focused = [];
        hear(after(table.match, [], { holders: [1] }));

        expect(slip()).toMatchObject({ kind: 'share', choice: place });
        expect(sheets().sheet).toEqual({ kind: 'player', seat: 1 });
        expect(focused).toEqual([]);
    });

    it('lets go of a pick that is not among the choices any more, but not of an event that still is', () => {
        start(inRoom('researcher'));
        press(() => part(Turn).onPick({ kind: 'share' }));
        hear(after(table.match, [], { legalActions: [{ kind: 'pass' }] }));
        expect(given(Slip)).toBeUndefined();

        leave();
        start(inRoom('turn-of-bot', { holders: [0], canWait: true }));

        const airlift = {
            kind: 'event',
            event: 'airlift',
            cityId: 'riga',
            pawn: null,
        } as const;

        press(() => slip().onPick(airlift));
        hear(
            after(table.match, [infected('riga')], {
                legalActions: table.match.legalActions.slice(1),
            }),
        );
        expect(slip().picked).toEqual(airlift);
    });

    it('takes "Try again" away, since that was about an older position', async () => {
        start(inRoom('scientist'));
        server.replies.push('offline', table.match);
        press(() => slipSend(table.match));
        await wait(100);
        expect(slip().message).toBe('not_sent');

        hear(after(table.match, [infected('riga')]));
        expect(slip().message).toBe('moved_on');
    });

    it('is asked for again after a move that nobody could confirm', async () => {
        start(inRoom('scientist'));
        server.replies.push('offline', 'offline');
        press(() => slipSend(table.match));
        await wait(100);
        expect(slip().message).toBe('unconfirmed');
        expect(updates.askNow).toHaveBeenCalled();

        hear(table.match);
        expect(slip().message).toBe('not_sent');
    });

    it('says that the connection is lost, and stops the own steps', async () => {
        updates.isLost = true;
        start(inRoom('second-epidemic'));
        await wait(3_000);

        expect(slip().message).toBe('lost');
        expect(server.requests).toEqual([]);
        press(() => slip().onAskNow!());
        expect(updates.askNow).toHaveBeenCalledOnce();
    });
});

/** Any move of the own turn. */
function slipSend(match: Match) {
    sheets().onSend(placeOf(match, 'pass')!);
}

describe('a move whose answer is lost, when the match has changed', () => {
    const forecast = inRoom('forecast-of-three', {
        clock: { kind: 'forecast', seat: 0, seconds: 60 },
    });
    const order = [...forecast.match.forecast!].reverse();
    const later = (seconds: number) => ({
        serverTime: new Date(SENT_AT + seconds * 1000).toISOString(),
    });

    it('is not taken for made when only another changed something, and can be sent again', async () => {
        start(inRoom('scientist'));

        const { match } = table;
        const others = after(match, [], { holders: [1] });

        press(() => part(Turn).onPick({ kind: 'actions' }));
        server.replies.push('offline', others);
        press(() => slip().onSend(0));
        await wait(100);
        expect(slip()).toMatchObject({
            message: 'not_sent',
            picked: { kind: 'actions' },
        });
        expect(shown().version).toBe(others.version);

        server.replies.push(
            after(others, [], { actedVersion: others.version }),
        );
        press(() => slip().onTryAgain());
        await wait(100);
        expect(server.requests.at(-1)).toEqual({
            version: others.version,
            action: 0,
        });
        expect(given(Slip)).toBeUndefined();
    });

    it('is not sent again when the choices are others by then', async () => {
        start(inRoom('scientist'));

        const others = after(table.match, [], {
            legalActions: table.match.legalActions.slice(1),
        });

        server.replies.push('offline', others);
        press(() => sheets().onSend(0));
        await wait(100);
        expect(slip().message).toBe('not_sent');

        press(() => slip().onTryAgain());
        await wait(100);
        expect(slip().message).toBe('moved_on');
        expect(server.addresses).toEqual(['post actions']);
    });

    it('can be sent again from its new place when it was an event', async () => {
        start(inRoom('turn-of-bot', { holders: [0], canWait: true }));

        const { match } = table;
        const others = after(match, [infected('riga')], {
            legalActions: match.legalActions.slice(1),
        });

        server.replies.push('offline', others);
        press(() => slip().onSend(2));
        await wait(500);
        expect(slip().message).toBe('not_sent');

        server.replies.push(after(others, [], { legalActions: [] }));
        press(() => slip().onTryAgain());
        await wait(100);
        expect(server.requests.at(-1)).toEqual({
            version: others.version,
            action: 1,
        });
    });

    it('never answers another question than the one it was for', async () => {
        start(inRoom('asked-for-card'));

        const { match } = table;
        const others = after(match, [], {
            question: { ...match.question!, seat: 2 },
        });

        server.replies.push('offline', others);
        press(() => slip().onSend(answers(match)!.yes));
        await wait(100);
        press(() => slip().onTryAgain());
        await wait(100);
        expect(server.addresses).toEqual(['post actions']);
    });

    it('is taken for made when the own last move is from that version', async () => {
        start(inRoom('scientist'));

        const { match } = table;

        press(() => part(Turn).onPick({ kind: 'actions' }));
        server.replies.push(
            'offline',
            after(after(match), [], { actedVersion: match.version }),
        );
        press(() => slip().onSend(0));
        await wait(100);
        expect(given(Slip)).toBeUndefined();
    });

    it.each([
        ['was made', true, null],
        ['was not made', false, 'not_sent'],
    ] as const)(
        'says so when the page hears later that it %s',
        async (_, isMade, message) => {
            start(inRoom('scientist'));

            const { match } = table;

            server.replies.push('offline', 'offline');
            press(() => sheets().onSend(0));
            await wait(100);
            expect(slip().message).toBe('unconfirmed');

            hear(
                after(match, [], {
                    actedVersion: isMade ? match.version : 0,
                }),
            );
            expect(given(Slip)?.message ?? null).toBe(message);
        },
    );

    it.each<[string, (press: ReturnType<typeof slip>) => void, Partial<Match>]>(
        [
            [
                '"Wait"',
                ({ onWait }) => onWait(),
                { canWait: false, clock: clock('event', 1, 30) },
            ],
            ['"Do not play"', ({ onPass }) => onPass!(), { hasPassed: true }],
        ],
    )(
        'is looked for in the newest position when it was %s',
        async (_, send, made) => {
            const holder = inRoom('turn-of-bot', {
                holders: [0, 1],
                canWait: true,
                clock: { kind: 'pause', seat: null, seconds: 20 },
            });
            const others = after(holder.match);

            start(holder);
            server.replies.push('offline', others);
            press(() => send(slip()));
            await wait(500);
            expect(slip().message).toBe('not_sent');

            server.replies.push('offline', after(others, [], made));
            press(() => slip().onTryAgain());
            await wait(100);
            expect(server.addresses).toEqual(['post pause', 'post pause']);
            expect(given(Slip)?.message ?? null).toBeNull();
        },
    );

    it('is looked for there too when it was the order of a Forecast', async () => {
        const others = after(forecast.match, [], { holders: [1] });

        start(forecast);
        server.replies.push('offline', others);
        press(() => sheets().onOrder(order));
        await wait(100);
        expect(sheets()).toMatchObject({ message: 'not_sent', order });

        server.replies.push(
            'offline',
            after(others, [], { forecastDraft: order }),
        );
        press(() => sheets().onTryAgain());
        await wait(100);
        expect(server.requests[2]).toEqual({
            version: others.version,
            cards: order,
        });
        expect(sheets()).toMatchObject({ message: null, order });
    });

    it.each([
        ['is answered in the last second', 60_400, 'answered', 60.5],
        ['is found when the time has run out', 55_000, 'silence', 65],
    ] as const)(
        'says nothing about the time when an own Forecast %s',
        async (_, sentAfter, first, seconds) => {
            start(forecast);
            await wait(sentAfter);

            const laid = after(
                forecast.match,
                [event('forecast_ordered', { seat: 0, cards: order })],
                {
                    forecast: null,
                    legalActions: [],
                    actedVersion: forecast.match.version,
                    ...later(seconds),
                },
            );

            server.replies.push(
                ...(first === 'silence' ? [first, laid] : [laid]),
            );
            press(() => sheets().onSend(0, order));
            await wait(first === 'silence' ? PATIENCE + 300 : 200);
            expect(shown().version).toBe(laid.version);
            expect(given(Slip)).toBeUndefined();
            expect(said().join()).not.toContain('Time is up');
        },
    );
});

describe('own steps after the draw', () => {
    it('go on by themselves, but not while someone else can play an event', async () => {
        const own = inRoom('second-epidemic');

        start({ ...own, match: { ...own.match, holders: [1] } });
        await wait(5_000);
        expect(server.requests).toEqual([]);

        hear(after(shown(), [], { holders: [] }));
        server.replies.push(after(shown(), [], { legalActions: [] }));
        await wait(1_200);
        expect(server.requests).toHaveLength(1);
        expect(server.addresses).toEqual(['post actions']);
    });
});

describe('"Wait" and "Do not play"', () => {
    const holder = inRoom('turn-of-bot', {
        holders: [0],
        canWait: true,
        clock: { kind: 'pause', seat: null, seconds: 20 },
    });
    const { match } = holder;

    it('go to the address of the pause with the version', async () => {
        start(holder);
        server.replies.push(
            after(match, [], { canWait: false, clock: clock('event', 0, 30) }),
        );
        press(() => slip().onWait());
        expect(slip().sending).not.toBeNull();
        await wait(500);
        expect(slip()).toMatchObject({ hasPressedWait: true, time: 30 });

        server.replies.push(
            after(shown(), [], {
                canWait: true,
                hasPassed: true,
                clock: clock('bot', 1, 0),
            }),
        );
        press(() => slip().onPass!());
        await wait(100);

        expect(server.addresses).toEqual(['post pause', 'post pause']);
        expect(server.requests).toEqual([
            { version: match.version, wait: true },
            { version: match.version + 1, wait: false },
        ]);
        expect(given(Slip)).toBeUndefined();
    });

    it('are not asked for again when the page is loaded after "Do not play"', () => {
        start({ ...holder, match: { ...match, hasPassed: true } });
        expect(given(Slip)).toBeUndefined();
    });

    it('say so when they fail, and "Try again" sends the same', async () => {
        start(holder);
        server.replies.push({ status: 500 });
        press(() => slip().onWait());
        await wait(500);
        expect(slip().message).toBe('failed');

        server.replies.push(after(match, [], { canWait: false }));
        press(() => slip().onTryAgain());
        await wait(100);
        expect(server.requests[1]).toEqual(server.requests[0]);
        expect(slip().message).toBeNull();
    });

    it('say so when they come too late', async () => {
        const next = after(match, [infected('riga')]);

        start(holder);
        server.replies.push({ status: 409, match: next }, next);
        press(() => slip().onWait());
        await wait(100);

        expect(slip().message).toBe('moved_on');
        expect(shown().version).toBe(next.version);
    });
});

describe('the order of a Forecast', () => {
    const own = inRoom('forecast-of-three', {
        clock: { kind: 'forecast', seat: 0, seconds: 60 },
    });
    const { match } = own;
    const [a, b, c] = match.forecast!;
    const draft = (from: Match, cards: string[]) =>
        after(from, [], { forecastDraft: cards });

    it('is sent while it is laid, the newest one, and never blocks or goes back', async () => {
        const first = [b, a, c];
        const last = [c, b, a];

        start(own);
        server.replies.push(draft(match, first));
        press(() => sheets().onOrder(first));
        press(() => sheets().onOrder([b, c, a]));
        press(() => sheets().onOrder(last));
        expect(sheets()).toMatchObject({ order: last, sending: null });

        server.replies.push(draft(draft(match, first), last));
        await wait(100);
        expect(server.addresses).toEqual(['put forecast', 'put forecast']);
        expect(server.requests).toEqual([
            { version: match.version, cards: first },
            { version: match.version + 1, cards: last },
        ]);
        expect(sheets().order).toEqual(last);
    });

    it('is laid back with the version of the last answer', async () => {
        const order = [b, a, c];

        start(own);
        server.replies.push(
            draft(match, order),
            after(draft(match, order), [], {
                forecast: null,
                legalActions: [],
            }),
        );
        press(() => sheets().onOrder(order));
        press(() => sheets().onSend(0, order));
        await wait(100);

        expect(server.addresses).toEqual(['put forecast', 'post actions']);
        expect(server.requests[1]).toEqual({
            version: match.version + 1,
            action: 0,
            cards: order,
        });
        expect(sheets().sheet).toBeNull();
    });

    it('says so in the sheet when it does not arrive, and "Try again" sends it', async () => {
        const order = [b, a, c];

        start(own);
        server.replies.push('offline', match);
        press(() => sheets().onOrder(order));
        await wait(100);
        expect(sheets()).toMatchObject({ message: 'not_sent', order });

        server.replies.push(draft(match, order));
        press(() => sheets().onTryAgain());
        await wait(100);
        expect(server.requests.at(-1)).toEqual({
            version: match.version,
            cards: order,
        });
        expect(sheets()).toMatchObject({ message: null, order });
    });

    it('begins with what was laid when the page is loaded again', () => {
        start(inRoom('forecast-of-three', { forecastDraft: [c, a, b] }));
        expect(sheets().order).toEqual([c, a, b]);
    });

    it('is only looked at by the others, until it is laid back', () => {
        const other = seenBy(own, 1);

        start(other);
        expect(sheets().sheet).toBeNull();
        press(() => slip().onOpenSheet({ kind: 'forecast' }));
        hear(draft(other.match, [c, b, a]));
        expect(sheets()).toMatchObject({
            sheet: { kind: 'forecast' },
            table: { match: { forecastDraft: [c, b, a] } },
        });

        hear(after(shown(), [], { forecast: null, forecastDraft: null }));
        expect(sheets().sheet).toBeNull();
    });
});

describe('a question', () => {
    const table = inRoom('researcher', {
        clock: { seconds: 100 },
    });
    const [trade] = trades(table.match).gives;
    const { place, seat } = trade.to[0];
    const asks = event('share_asked', {
        seat: 0,
        askedSeat: seat,
        card: trade.card,
        giver: 0,
        receiver: seat,
    });
    const question = {
        seat: 0,
        askedSeat: seat,
        type: 'share',
        action: { card: trade.card, giver: 0, receiver: seat },
    } as const;

    it('to another waits for them, and after a no the choice is open again', async () => {
        start(table);
        press(() => part(Turn).onPick({ kind: 'share' }));
        press(() => slip().onChoose(String(place)));
        server.replies.push(
            after(table.match, [asks], {
                question,
                legalActions: [],
                clock: clock('answer', seat, 60),
            }),
        );
        press(() => slip().onSend(place));
        await wait(100);
        expect(slip()).toMatchObject({ kind: 'waiting', time: 60 });

        hear(
            after(shown(), [event('share_refused', { seat })], {
                question: null,
                legalActions: table.match.legalActions,
                clock: clock('turn', 0, 110),
            }),
        );

        const { name } = table.match.seats[seat];

        expect(slip()).toMatchObject({
            kind: 'share',
            choice: String(place),
            message: { note: `${name} said no. Nothing was used.` },
        });
    });

    it('that was answered too late says so', async () => {
        const asked = inRoom('asked-for-card', {
            clock: { kind: 'answer', seat: 0, seconds: 60 },
        });
        const { match } = asked;
        const next = after(match, [event('share_refused', { seat: 0 })], {
            question: null,
            legalActions: [],
            clock: clock('turn', 1, 90),
        });

        start(asked);
        server.replies.push({ status: 409, match: next }, next);
        press(() => slip().onSend(answers(match)!.yes));
        await wait(100);

        expect(slip().message).toBe('too_late');
    });

    it('lies over what the person had open, and closes the sheet', () => {
        const before = inRoom('asked-for-card', {
            question: null,
            legalActions: [],
        });

        start(before);
        press(() => part(WorldMap).onPress(['cebu']));
        press(() => part(Seats).onOpen(1));
        focused = [];
        hear({
            ...inRoom('asked-for-card').match,
            version: before.match.version + 1,
        });

        expect(slip().kind).toBe('question');
        expect(sheets().sheet).toBeNull();
        expect(focused).toEqual([]);
    });
});

describe('the seat', () => {
    const own = inRoom('scientist');
    const held = (match: Match, heldByBot = true) => ({
        seats: match.seats.map((seat, index) =>
            index === match.seat ? { ...seat, heldByBot } : seat,
        ),
    });

    it('is left from the menu, after a question', () => {
        start(own);
        press(() => part(StatusLine).onLeave!());
        expect(sheets().sheet).toEqual({ kind: 'leave' });

        // Nobody can leave twice, or a match that is over.
        hear(after(own.match, [], held(own.match)));
        expect(sheets().sheet).toBeNull();
        expect(part(StatusLine).onLeave).toBeUndefined();
    });

    it('that a bot holds can be taken back', async () => {
        const match = {
            ...own.match,
            ...held(own.match),
            legalActions: [],
        };

        start({ ...own, match });
        expect(slip()).toMatchObject({ message: 'seat_held' });

        server.replies.push(after(match, [], held(match, false)));
        press(() => slip().onTakeSeat!());
        await wait(100);

        expect(server.addresses).toEqual(['post seat']);
        expect(slip().message).toEqual({
            note: 'Your seat is yours again. You play from your next turn.',
        });
        expect(said()).toContain(
            'Your seat is yours again. You play from your next turn.',
        );
    });

    it('that cannot be taken back says so, and "Try again" does it', async () => {
        const match = { ...own.match, ...held(own.match), legalActions: [] };

        start({ ...own, match });
        server.replies.push('silence', match);
        press(() => slip().onTakeSeat!());
        await wait(PATIENCE + 200);
        expect(slip().message).toBe('not_sent');

        server.replies.push(after(match, [], held(match, false)));
        press(() => slip().onTryAgain());
        await wait(100);
        expect(server.addresses).toEqual(['post seat', 'post seat']);
    });

    it('keeps the turn after the first missed one, and says so', () => {
        start(own);
        hear(
            after(own.match, [], {
                missedTurns: 1,
                legalActions: [],
                clock: { kind: 'bot', seat: 0, endsAt: null },
            }),
        );

        const text =
            'Time is up. A bot finishes your turn. If you miss the next one too, a bot keeps your seat.';

        expect(slip().message).toEqual({ note: text });
        expect(said()).toEqual([text]);
        press(() => slip().onDismiss());
        expect(given(Slip)).toBeUndefined();
    });

    it('says once what the game discarded when the time ran out', () => {
        start(
            inRoom('over-the-limit', {
                clock: { kind: 'discard', seconds: 60 },
            }),
        );
        hear(
            after(
                table.match,
                [event('card_discarded', { seat: 0, card: 'salvador' })],
                {
                    serverTime: new Date(SENT_AT + 61_000).toISOString(),
                    legalActions: [],
                },
            ),
        );

        const note = 'Time is up. The game discarded Salvador.';

        expect(slip().message).toEqual({ note });
        expect(said()).toEqual([note]);
        expect(focused).toEqual([]);
    });

    it('of another is told when a bot takes it, and when they are back', () => {
        start(inRoom('start', { events: [] }));

        const { match } = table;
        const away = {
            seats: match.seats.map((seat, index) => ({
                ...seat,
                heldByBot: index === 1,
            })),
        };

        hear(after(match, [], away));
        hear(after(after(match), [], { seats: match.seats }));
        expect(said()).toEqual([
            'A bot now plays for Ingrid.',
            'Ingrid is back.',
        ]);
    });
});

it('the slip when the match begins goes away with "To the table"', () => {
    start(inRoom('start'));
    expect(slip().kind).toBe('begin');
    press(() => slip().onBegin!());
    expect(given(Slip)).toBeUndefined();
});

it('an event card in the hand opens it in the turn of another, also after "Do not play"', async () => {
    const holder = inRoom('turn-of-bot', { holders: [0], canWait: true });

    start(holder);
    press(() => slip().onFold());
    expect(given(Slip)).toBeUndefined();
    press(() => part(Hand).onPress('airlift'));
    expect(slip().kind).toBe('pause');
});

it('"Show again" holds nothing back in a room, and is gone when a bot has acted', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: false }));

    const { match } = inRoom('turn-of-bot', {
        pieces: { riga: { glass: 3 } },
        outbreaks: 0,
        infectionDiscard: [],
        infectionDeckCount: 5,
    });
    const chained = after(
        match,
        [
            event('city_infected', {
                cityId: 'riga',
                fever: 'glass',
                pieces: 0,
                epidemic: false,
                isProtected: false,
            }),
            event('outbreak', {
                cityId: 'riga',
                fever: 'glass',
                number: 1,
                infected: ['goteborg'],
                waiting: [],
                protected: [],
            }),
        ],
        {
            pieces: { riga: { glass: 3 }, goteborg: { glass: 1 } },
            outbreaks: 1,
            infectionDiscard: ['riga'],
            infectionDeckCount: 4,
        },
    );

    start({ ...inRoom('turn-of-bot'), match });
    hear(chained);
    press(() => part(Turn).onOpenSince());
    press(() => sheets().onShowAgain!());
    press(() => part(WorldMap).onPlay('again'));
    expect(part(WorldMap).replays).toBe(1);

    hear(after(chained));
    expect(shown().version).toBe(chained.version + 1);
    expect(sheets().onShowAgain).toBeUndefined();
});
