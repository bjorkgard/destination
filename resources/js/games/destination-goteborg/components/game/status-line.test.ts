import { createElement } from 'react';
import type { ComponentProps } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
    beforeAll,
    beforeEach,
    describe,
    expect,
    it,
    vi,
} from 'vite-plus/test';
import { setLocaleFrom } from '@/lib/i18n';
import type { GameData, GameEvent, GameMap, Rules } from '@/types/game';
import { Announcements } from './announcements';
import { STATUS_TITLE_ID, StatusLine, statusText } from './status-line';

const { time } = vi.hoisted(() => ({
    time: { left: null as number | null, ref: null as object | null },
}));

vi.mock('@/hooks/use-seconds-left', () => ({
    useSecondsLeft: () => time.left,
}));

// A static render runs no effects and forgets its refs, so here they run at once and are kept from one second to the next.
vi.mock('react', async (importOriginal) => ({
    ...(await importOriginal<typeof import('react')>()),
    useRef: (current: unknown) => (time.ref ??= { current }),
    useEffectEvent: (callback: unknown) => callback,
    useEffect: (effect: () => void) => effect(),
}));

const map = {
    stations: [
        { id: 'a', name: 'Alfa' },
        { id: 'b', name: 'Beta' },
    ],
    routes: [{ id: 'a-b', from: 'a', to: 'b', length: 1, type: '1' }],
} as unknown as GameMap;

const rules = { lastRoundCars: 3 } as Rules;

const DRAW = [{ kind: 'draw_blind' }] as GameData['legalActions'];

/** A room game of you, Anna and Bo, in which Anna is to act. */
function game({
    view,
    ...rest
}: Partial<Omit<GameData, 'view'>> & {
    view?: Partial<GameData['view']>;
} = {}): GameData {
    return {
        isRoom: true,
        seats: ['Sven', 'Anna', 'Bo'].map((name) => ({
            name,
            heldByBot: false,
            left: false,
        })),
        legalActions: [],
        events: [],
        results: null,
        ...rest,
        view: {
            seat: 0,
            phase: 'choose_action',
            activeSeat: 1,
            turnOrder: [0, 1, 2],
            turnsLeft: null,
            seats: [0, 1, 2].map(() => ({ tripCount: 2 })),
            ...view,
        },
    } as unknown as GameData;
}

const event = (sequence: number, type: string, data: object) =>
    ({ sequence, type, data }) as unknown as GameEvent;
const boClaimed = event(1, 'route_claimed', {
    seat: 2,
    routeId: 'a-b',
    points: 1,
});
const annaDrew = event(2, 'blind_card_drawn', { seat: 1 });
const youDrew = event(3, 'blind_card_drawn', { seat: 0, type: '1' });
const rowFilled = event(4, 'row_filled', { faceUp: [] });

const yourTurn = game({ legalActions: DRAW, view: { activeSeat: 0 } });

function say(position: GameData, more: object = {}) {
    return statusText({
        game: position,
        map,
        rules,
        isSending: false,
        secondsLeft: null,
        ...more,
    });
}

const render = (props: Partial<ComponentProps<typeof StatusLine>> = {}) =>
    renderToStaticMarkup(
        createElement(StatusLine, {
            game: yourTurn,
            map,
            rules,
            deadline: null,
            isSending: false,
            announcements: [],
            onAnnounce: () => {},
            ...props,
        }),
    );

beforeAll(() =>
    setLocaleFrom({ locale: 'en', translations: { locale: 'en', texts: {} } }),
);

beforeEach(() => {
    time.left = null;
    time.ref = null;
});

describe('the second line', () => {
    const lastRound = game({ view: { turnsLeft: 2, activeSeat: 2 } });
    const news = game({ events: [boClaimed, annaDrew, youDrew, rowFilled] });

    it('says first that the move is being sent', () => {
        const more = { isSending: true, secondsLeft: 5 };

        expect(say(lastRound, more)).toEqual({
            title: 'Sending your move…',
            line: 'The next player goes after your turn.',
        });
        expect(say({ ...lastRound, isRoom: false }, more).line).toBe(
            'The bots play after your turn.',
        );
    });

    it('says that time is up, or what your last 30 seconds end with, before the last round', () => {
        const own = game({
            legalActions: DRAW,
            view: { activeSeat: 0, turnsLeft: 1 },
        });

        expect(say(own, { secondsLeft: 0 }).line).toBe(
            'Time is up. Getting the latest position…',
        );
        expect(say(own, { secondsLeft: 30 }).line).toBe(
            'A bot plays your turn when time is up.',
        );
        expect(say(own, { secondsLeft: 31 })).toEqual({
            title: 'Your last turn',
            line: 'Last round. This is your last turn.',
        });
    });

    it('does not say what the last seconds of another end with', () => {
        expect(say(news, { secondsLeft: 5 }).line).toBe(
            'Anna drew from the deck.',
        );
    });

    it.each([
        [
            'your turn is to come',
            { activeSeat: 2, turnsLeft: 2 },
            'You have one turn left.',
        ],
        [
            'your turn is over',
            { activeSeat: 1, turnsLeft: 1 },
            'You have no more turns.',
        ],
        [
            'a bot plays your turn',
            { activeSeat: 0, turnsLeft: 1 },
            'You have no more turns.',
        ],
    ])(
        'says in the last round that %s, before what the others did',
        (_, view, turns) => {
            expect(say(game({ events: [annaDrew], view })).line).toBe(
                `Last round. ${turns}`,
            );
        },
    );

    it('says the latest that another did, and a claim is short', () => {
        expect(say(news)).toEqual({
            title: 'Anna is choosing',
            line: 'Anna drew from the deck.',
        });
        expect(say(game({ events: [annaDrew, boClaimed] })).line).toBe(
            'Bo claimed a route.',
        );
        expect(say(game({ events: [youDrew, rowFilled] })).line).toBe(
            '2 turns until yours.',
        );
    });

    it.each([
        ['it is your turn', yourTurn, 'Draw cards.'],
        [
            'another chooses trips',
            game({ view: { phase: 'choose_trips' } }),
            '2 turns until yours.',
        ],
        [
            'several choose their first trips',
            game({
                view: {
                    phase: 'starting_trips',
                    activeSeat: null,
                    seats: [2, 0, 0].map((tripCount) => ({
                        tripCount,
                    })) as GameData['view']['seats'],
                },
            }),
            '2 players are choosing trips.',
        ],
        [
            'a bot plays your turn',
            game({ view: { activeSeat: 0 } }),
            'You play from your next turn.',
        ],
        [
            'a bot has your seat',
            game({
                seats: game().seats.with(0, {
                    ...game().seats[0],
                    heldByBot: true,
                }),
            }),
            'Take it back for your next turn.',
        ],
        [
            'the game is over',
            game({
                results: [1, 2, 3].map((placement) => ({
                    placement,
                })) as GameData['results'],
                view: { phase: 'finished', activeSeat: null, turnsLeft: 0 },
            }),
            'You won.',
        ],
    ])('keeps the line of the position when %s', (_, position, line) => {
        expect(say({ ...position, events: [annaDrew] }).line).toBe(line);
    });
});

describe('the status line', () => {
    it('has the title as the heading that can take the focus, and carries the names of the lamp', () => {
        time.left = 42;

        expect(render()).toMatch(
            new RegExp(
                `<h1 id="${STATUS_TITLE_ID}" tabindex="-1"[^>]*>Your turn</h1>`,
            ),
        );
        expect(render()).toContain('data-lamp="status"');
        expect(render()).toMatch(
            /role="timer" data-lamp="clock"[^>]*><span class="sr-only">Time left<\/span> 0:42</,
        );
    });

    it('has no clock without a time limit', () => {
        expect(render()).not.toContain('timer');
    });

    it('cuts only the name of another player, never the words after it', () => {
        const html = render({ game: game({ events: [boClaimed] }) });

        expect(html).toMatch(
            /class="[^"]*truncate[^"]*">Anna<.*> is choosing</,
        );
        expect(html).toMatch(
            /class="[^"]*truncate[^"]*">Bo<.*> claimed a route\.</,
        );
        expect(render()).not.toContain('truncate');
    });

    it('announces your own time at 30 and 10 seconds, once each', () => {
        const onAnnounce = vi.fn();

        for (time.left of [31, 30, 31, 30, 10, 9]) {
            render({ onAnnounce });
        }

        expect(onAnnounce.mock.calls).toEqual([
            ['30 seconds left.'],
            ['10 seconds left.'],
        ]);
    });

    it('does not announce the time of another', () => {
        const onAnnounce = vi.fn();

        for (time.left of [31, 30]) {
            render({ game: game(), onAnnounce });
        }

        expect(onAnnounce).not.toHaveBeenCalled();
    });
});

describe('the sign of the last round, on a phone on its side', () => {
    const sign =
        /<span aria-hidden="true" class="hidden [^"]*table-side:[^"]*"[^>]*>Last round<\/span>/;
    const inLastRound = (view: Partial<GameData['view']> = {}) =>
        game({ view: { turnsLeft: 2, activeSeat: 2, ...view } });

    it('is there while another player acts, and stays while you send a move', () => {
        expect(render({ game: inLastRound() })).toMatch(sign);
        expect(render({ game: inLastRound(), isSending: true })).toMatch(sign);
    });

    it('is not there before the last round, nor after the end', () => {
        expect(render({ game: game() })).not.toMatch(sign);
        expect(
            render({
                game: {
                    ...inLastRound({ activeSeat: null, turnsLeft: 0 }),
                    results: [1, 2, 3].map((placement) => ({
                        placement,
                    })) as GameData['results'],
                },
            }),
        ).not.toMatch(sign);
    });
});

describe('the hidden status texts', () => {
    // An open dialog hides everything from a screen reader but what has aria-live.
    const live = /<div role="status" aria-live="polite"[^>]*>(.*?)<\/div>/;

    it('is live in a room, with the announcements', () => {
        const announcements = [{ id: 1, text: 'Bo is back.' }];

        expect(render({ announcements })).toMatch(live);
        expect(
            live.exec(
                renderToStaticMarkup(
                    createElement(Announcements, { announcements }),
                ),
            )![1],
        ).toBe('<p>Bo is back.</p>');
    });

    it('is live against bots, with the status and the new routes', () => {
        const position = { ...yourTurn, isRoom: false, events: [boClaimed] };

        expect(live.exec(render({ game: position }))![1]).toBe(
            '<p>Your turn</p><p>Draw cards.</p><p>1 new route claimed.</p>',
        );
        expect(
            live.exec(render({ game: position, isSending: true }))![1],
        ).not.toContain('claimed');
    });
});
