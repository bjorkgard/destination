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
import { discards, placeOf } from './lib/choices';
import { EVENT_PAUSE, STEP_PAUSE, tableMoment } from './lib/moment';
import type { Picked } from './lib/moment';
import { event, saved } from './lib/saved.test-helper';
import type { Match, MatchEvent } from './types';
import { useClock, useMatch } from './use-match';

type Options = {
    onCancelToken: (token: { cancel: () => void }) => void;
    onSuccess?: (answer: unknown) => void;
    onError?: () => void;
    onHttpException?: (response: { status: number; data: string }) => void;
};

/** What the server does with a request: a position, a status with a position, or nothing at all. */
type Reply = Match | { status: number; match?: Match } | 'offline' | 'silence';

const { react, server } = vi.hoisted(() => ({
    react: {
        slots: [] as {
            value?: unknown;
            deps?: unknown[];
            cleanup?: (() => void) | void;
        }[],
        next: 0,
        isStale: false,
    },
    server: {
        replies: [] as unknown[],
        /** What was asked for, in order. */
        requests: [] as unknown[],
    },
}));

// Without a browser: state and effects are kept by the order of the calls, and render() below runs the hooks again.
vi.mock('react', () => {
    const slot = (first: () => unknown) =>
        (react.slots[react.next++] ??= { value: first() });
    const useState = (initial: unknown) => {
        const kept = slot(() =>
            typeof initial === 'function' ? initial() : initial,
        );

        return [
            kept.value,
            (next: unknown) => {
                kept.value =
                    typeof next === 'function' ? next(kept.value) : next;
                react.isStale = true;
            },
        ];
    };

    return {
        useState,
        useRef: (current: unknown) => slot(() => ({ current })).value,
        useEffectEvent: (callback: unknown) => callback,
        useEffect: (effect: () => (() => void) | void, deps: unknown[]) => {
            const kept = slot(() => undefined);

            if (kept.deps?.every((dep, index) => dep === deps[index])) {
                return;
            }

            kept.cleanup?.();
            kept.deps = deps;
            kept.cleanup = effect();
        },
    };
});

vi.mock('@inertiajs/react', async () => {
    const { useState } = await import('react');

    async function answer(options: Options): Promise<unknown> {
        const reply = server.replies.shift() as Reply;

        if (reply === 'silence') {
            return new Promise((_, reject) =>
                options.onCancelToken({
                    cancel: () => reject(new Error('cancelled')),
                }),
            );
        }

        options.onCancelToken({ cancel: () => {} });
        await Promise.resolve();

        if (reply === 'offline') {
            throw new Error('offline');
        }

        if (!('status' in reply) || typeof reply.status === 'string') {
            options.onSuccess?.(reply);

            return reply;
        }

        if (reply.status === 422) {
            options.onError?.();

            return undefined;
        }

        options.onHttpException?.({
            status: reply.status,
            data: JSON.stringify(reply.match ?? {}),
        });

        throw new Error(`status ${reply.status}`);
    }

    return {
        useRemember: (initial: unknown) => useState(initial),
        useHttp: () => {
            let data = () => ({});

            return {
                transform: (next: typeof data) => {
                    data = next;
                },
                submit: (_route: unknown, options: Options) => {
                    server.requests.push(data());

                    return answer(options);
                },
                get: (url: string, options: Options) => {
                    server.requests.push(/since=(\d+)/.exec(url)![1]);

                    return answer(options);
                },
            };
        },
    };
});

const reload = vi.fn();
const announce = vi.fn();
const onShown = vi.fn();
let table = saved('draw');
let picked: Picked | null = null;
let hook: ReturnType<typeof useMatch>;
let secondsLeft: number | null;
let extra: { isSheetOpen: boolean; isTabHidden: boolean };

/** Runs the hooks as the page does, until nothing changes. */
function render() {
    do {
        react.isStale = false;
        react.next = 0;
        hook = useMatch(table, { announce, onShown });

        const { goesOn } = tableMoment({
            match: hook.match,
            events: hook.events,
            picked,
            pause: hook.pause,
            isMovePending: hook.sending !== null,
            hasMessage: hook.message !== null,
            ending: 'new',
            ...extra,
        });

        secondsLeft = useClock(goesOn, hook.match.version, {
            onEnd: () => hook.send(placeOf(hook.match, 'go_on')!),
            onLastSeconds: (seconds) => announce(`${seconds} left`),
        });
    } while (react.isStale);
}

/** Lets time pass, a little at a time, as a page that is drawn again after every change. */
async function wait(milliseconds: number) {
    for (let passed = 0; passed < milliseconds; passed += 100) {
        await vi.advanceTimersByTimeAsync(100);
        render();
    }
}

const settle = () => wait(100);

function start(name: string, changes: Partial<Match> = {}) {
    table = saved(name, changes);
    render();
}

/** The position after a move, with what happened in it. */
function after(
    match: Match,
    events: MatchEvent[],
    changes: Partial<Match> = {},
): Match {
    const last = match.events.at(-1)?.sequence ?? 0;

    return {
        ...match,
        version: match.version + 1,
        ...changes,
        events: events.map((one, index) => ({
            ...one,
            sequence: last + index + 1,
        })),
    };
}

const types = () => hook.events.map(({ type }) => type);
const drew = event('cards_drawn', { seat: 0, cards: ['riga', 'cebu'] });
const spread = event('spread_started', { cards: 2 });
const infected = (cityId: string) =>
    event('city_infected', {
        cityId,
        fever: 'glass',
        pieces: 1,
        epidemic: false,
        isProtected: false,
    });

beforeAll(() =>
    setLocaleFrom({ locale: 'en', translations: { locale: 'en', texts: {} } }),
);

beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('window', { location: { reload } });
    picked = null;
    extra = { isSheetOpen: false, isTabHidden: false };
});

afterEach(() => {
    react.slots.forEach(({ cleanup }) => cleanup?.());
    react.slots.length = 0;
    server.replies.length = 0;
    server.requests.length = 0;
    vi.clearAllMocks();
    vi.unstubAllGlobals();
    vi.useRealTimers();
});

describe('going on by itself', () => {
    it('sends "go on" after a second when nothing else can be done', async () => {
        start('second-epidemic');
        server.replies.push(
            after(hook.match, [spread], { legalActions: [], version: 3 }),
        );
        await wait(STEP_PAUSE - 100);
        expect(server.requests).toEqual([]);

        await wait(200);
        expect(server.requests).toEqual([{ version: 2, action: 0 }]);
        expect(hook.match.version).toBe(3);
    });

    it('never draws by itself', async () => {
        start('draw');
        await wait(EVENT_PAUSE * 2);

        expect(server.requests).toEqual([]);
        expect(secondsLeft).toBeNull();
    });

    it("waits 20 seconds in a bot's turn with an event, and says once that 10 are left", async () => {
        start('turn-of-bot');
        expect(secondsLeft).toBe(20);

        await wait(5_000);
        expect(secondsLeft).toBe(15);

        await wait(6_000);
        expect(announce.mock.calls).toEqual([['10 left']]);

        server.replies.push(after(hook.match, [], { legalActions: [] }));
        await wait(8_800);
        expect(server.requests).toEqual([]);

        await wait(300);
        expect(server.requests).toHaveLength(1);
        expect(
            announce.mock.calls.filter(([text]) => text === '10 left'),
        ).toHaveLength(1);
    });

    it.each([
        ['a sheet is open', { isSheetOpen: true }],
        ['the tab is hidden', { isTabHidden: true }],
    ])(
        'counts no time while %s, and then goes on from there',
        async (_, still) => {
            start('turn-of-bot');
            await wait(15_000);

            extra = { ...extra, ...still };
            render();
            await wait(60_000);
            expect(server.requests).toEqual([]);

            extra = { isSheetOpen: false, isTabHidden: false };
            render();
            expect(secondsLeft).toBe(5);

            server.replies.push(after(hook.match, [], { legalActions: [] }));
            await wait(5_200);
            expect(server.requests).toHaveLength(1);
        },
    );

    it('stops for good at that pause after "Wait", and begins anew at the next one', async () => {
        start('turn-of-bot');
        await wait(19_000);
        hook.holdOn();
        render();
        await wait(60_000);
        expect(server.requests).toEqual([]);

        const { match } = hook;

        server.replies.push(after(match, []));
        hook.send(placeOf(match, 'go_on')!);
        await settle();
        expect(hook.match.version).toBe(match.version + 1);
        expect(secondsLeft).toBeGreaterThan(18);
    });

    it('stops when Airlift is begun just before the time is out, also while the pawn and the city are chosen', async () => {
        start('turn-of-bot');
        await wait(19_900);
        hook.holdOn();
        picked = { kind: 'event', event: 'airlift', cityId: null };
        render();
        await wait(30_000);
        picked = null;
        render();
        await wait(30_000);

        expect(server.requests).toEqual([]);
    });

    it('takes a second for each step while the slip is folded, until the turn of the next bot', async () => {
        start('turn-of-bot');
        hook.foldSlip();
        render();

        const second = after(hook.match, []);
        const third = after(second, [], { activeSeat: 2 });

        server.replies.push(second, third);
        await wait(1_200);
        expect(hook.match.version).toBe(second.version);
        await wait(1_200);
        expect(hook.match.version).toBe(third.version);
        expect(secondsLeft).toBeGreaterThan(18);

        hook.foldSlip();
        render();
        hook.openSlip();
        render();
        expect(secondsLeft).toBe(20);
    });

    it('stands still when it fails, until the person tries again', async () => {
        start('second-epidemic');

        const { match } = hook;

        server.replies.push({ status: 500 });
        await wait(30_000);
        expect(server.requests).toHaveLength(1);
        expect(hook.message).toBe('failed');

        server.replies.push(after(match, [spread], { legalActions: [] }));
        hook.tryAgain();
        await settle();
        expect(hook.message).toBeNull();
        expect(types()).toEqual([
            ...match.events.map(({ type }) => type),
            'spread_started',
        ]);
    });
});

describe('what happened since the last move', () => {
    it('keeps a draw, an outbreak and automatic steps, and is emptied by the next chosen move', async () => {
        start('draw', { events: [] });

        const goOn = [{ kind: 'go_on' as const }];
        const drawn = after(hook.match, [drew], {
            phase: 'spread',
            legalActions: goOn,
        });
        const begun = after(drawn, [spread, infected('riga')], {
            phase: 'infection-card',
            legalActions: goOn,
        });
        const own = after(begun, [infected('athens')], {
            phase: 'actions',
            legalActions: [{ kind: 'pass' }],
        });

        server.replies.push(drawn, begun, own);
        hook.send(0);
        await wait(3_000);
        expect(types()).toEqual([
            'cards_drawn',
            'spread_started',
            'city_infected',
            'city_infected',
        ]);

        server.replies.push(
            after(own, [event('passed', { seat: 0, actionsLeft: 1 })]),
        );
        hook.send(0);
        await settle();
        expect(types()).toEqual(['passed']);
    });

    it('is read out as one message for each answer, whole and in order, with only what is new', async () => {
        start('draw', { events: [infected('perth')] });
        server.replies.push(
            after(
                hook.match,
                ['riga', 'athens', 'prague', 'dublin'].map(infected),
                { legalActions: [] },
            ),
        );
        hook.send(0);
        await settle();

        expect(announce).toHaveBeenCalledTimes(1);
        expect(announce).toHaveBeenCalledWith(
            'Riga got 1 Glass. Athens got 1 Glass. Prague got 1 Glass. Dublin got 1 Glass.',
        );
    });

    it('says once in each turn that an event can be played', async () => {
        start('quiet-night');

        const pause = saved('turn-of-bot').match;
        const first = { ...pause, version: 10, events: [] };

        table = { ...table, match: first };
        render();
        server.replies.push(after(first, []), after(after(first, []), []));
        hook.send(placeOf(first, 'go_on')!);
        await settle();
        hook.send(placeOf(first, 'go_on')!);
        await settle();

        expect(
            announce.mock.calls.filter(([text]) =>
                text.includes('You can play an event now'),
            ),
        ).toHaveLength(1);
    });
});

describe('several cards to discard', () => {
    it('are sent one at a time, each by its place in the newest list', async () => {
        start('over-the-limit');

        const { match } = hook;
        const [first, second] = discards(match).map(({ id }) => id);
        const without = (position: Match, card: string) => ({
            legalActions: position.legalActions.filter(
                (action) => action.kind !== 'discard' || action.card !== card,
            ),
        });
        const thrown = (card: string) =>
            event('card_discarded', { seat: 0, card });
        const one = after(match, [thrown(first)], without(match, first));

        server.replies.push(
            one,
            after(one, [thrown(second)], { legalActions: [] }),
        );
        hook.discard([first, second]);
        await settle();

        expect(server.requests).toEqual([
            { version: match.version, action: discards(match)[0].place },
            {
                version: one.version,
                action: discards(one).find(({ id }) => id === second)!.place,
            },
        ]);
        expect(types()).toEqual(['card_discarded', 'card_discarded']);
    });
});

describe('when a move fails', () => {
    it('sends nothing for a second press while the first is under way', async () => {
        start('draw');
        server.replies.push(after(hook.match, [drew], { legalActions: [] }));
        hook.send(0);
        hook.send(0);
        await settle();

        expect(server.requests).toHaveLength(1);
    });

    it('ignores the second press of a double one on what has come instead', async () => {
        start('draw');

        const next = after(hook.match, [drew], {
            legalActions: [{ kind: 'pass' }],
        });

        server.replies.push(next, after(next, [], { legalActions: [] }));
        hook.press(0);
        await settle();
        hook.press(0);
        expect(server.requests).toHaveLength(1);

        await wait(500);
        hook.press(0);
        expect(server.requests).toHaveLength(2);
    });

    it('shows the move when no answer came but it was played', async () => {
        start('draw');

        const { match } = hook;

        server.replies.push(
            'silence',
            after(match, [drew], { legalActions: [] }),
        );
        hook.send(0);
        await wait(PATIENCE + 200);

        expect(server.requests).toEqual([
            { version: match.version, action: 0 },
            `${match.version}`,
        ]);
        expect(hook.message).toBeNull();
        expect(hook.match.version).toBe(match.version + 1);
        expect(types()).toContain('cards_drawn');
    });

    it('offers to send the same again when it was not played', async () => {
        start('draw');

        const { match } = hook;

        server.replies.push('offline', match);
        hook.send(0);
        await settle();
        expect(hook.message).toBe('not_sent');

        server.replies.push(after(match, [drew], { legalActions: [] }));
        hook.tryAgain();
        await settle();

        expect(server.requests.at(-1)).toEqual({
            version: match.version,
            action: 0,
        });
        expect(hook.message).toBeNull();
    });

    it('asks to check the table when not even the position came', async () => {
        start('draw');

        const { match } = hook;

        server.replies.push('offline', 'offline');
        hook.send(0);
        await settle();
        expect(hook.message).toBe('unconfirmed');
        expect(hook.sending).toBeNull();

        server.replies.push(after(match, [drew], { legalActions: [] }));
        hook.checkTable();
        await settle();
        expect(hook.message).toBeNull();
        expect(hook.match.version).toBe(match.version + 1);
    });

    it('shows the new position after a move from an old one', async () => {
        start('draw');
        server.replies.push({
            status: 409,
            match: after(hook.match, [drew], { version: 9, legalActions: [] }),
        });
        hook.send(0);
        await settle();

        expect(hook.match.version).toBe(9);
        expect(hook.message).toBe('moved_on');

        hook.dismiss();
        render();
        expect(hook.message).toBeNull();
    });

    it('keeps the choice when the move is refused, and fetches the position', async () => {
        start('draw');

        const { match } = hook;

        server.replies.push({ status: 422 }, match);
        hook.send(0);
        await settle();

        expect(hook.message).toBe('rejected');
        expect(server.requests).toHaveLength(2);
        expect(onShown).not.toHaveBeenCalled();
    });

    it.each([
        [404, 'not_found'],
        [419, 'expired'],
    ])('stops everything after %s', async (status, message) => {
        start('second-epidemic');
        server.replies.push({ status });
        await wait(1_200);
        expect(hook.message).toBe(message);

        hook.send(0);
        hook.tryAgain();
        await wait(60_000);
        expect(server.requests).toHaveLength(1);
    });

    it('stops everything when beta access is lost while a move is being sent', async () => {
        start('draw');
        server.replies.push('silence', { status: 404 });
        hook.send(0);
        await wait(PATIENCE + 200);
        expect(hook.message).toBe('not_found');

        hook.send(0);
        hook.checkTable();
        await wait(60_000);
        expect(server.requests).toHaveLength(2);
    });

    it('loads the page again when the shared password has run out', async () => {
        start('draw');
        server.replies.push({ status: 401 });
        hook.send(0);
        await settle();

        expect(reload).toHaveBeenCalledOnce();
        expect(hook.message).toBeNull();
    });
});

it('sends a Forecast of three cards in the order of the person', async () => {
    start('forecast-of-three');

    const { match } = hook;
    const cards = match.forecast!.toReversed();

    server.replies.push(after(match, [], { legalActions: [] }));
    hook.send(placeOf(match, 'order_forecast')!, cards);
    await settle();

    expect(cards).toHaveLength(3);
    expect(server.requests).toEqual([
        { version: match.version, action: 0, cards },
    ]);
});

it('tells the page of a new position, and whether the person pressed for it', async () => {
    start('second-epidemic');

    const own = after(hook.match, []);

    server.replies.push(own, after(own, [], { legalActions: [] }));
    await wait(1_200);
    expect(onShown).toHaveBeenLastCalledWith(own, false);

    // Later than what counts as the second press of a double one.
    await wait(500);
    hook.press(0);
    await wait(100);
    expect(onShown).toHaveBeenLastCalledWith(expect.anything(), true);
});
