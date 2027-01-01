import {
    afterEach,
    beforeEach,
    describe,
    expect,
    it,
    vi,
} from 'vite-plus/test';
import type { GameData, SeatResult } from '@/types/game';
import { useTableEffects } from './use-table-effects';
import { AUTO_OPEN } from './your-flight';

type Effect = { run: () => void | (() => void); deps?: unknown[] };

const react = vi.hoisted(() => ({
    cells: [] as unknown[],
    next: 0,
    layoutEffects: [] as Effect[],
    effects: [] as Effect[],
}));

// Without a browser nothing is drawn, so here the hook keeps its state between the calls, and draw() runs its effects.
vi.mock('react', async (importOriginal) => {
    const cell = <Value>(start: Value): { current: Value } =>
        (react.cells[react.next++] ??= { current: start }) as {
            current: Value;
        };

    return {
        ...(await importOriginal<typeof import('react')>()),
        useRef: cell,
        useState: (start: unknown) => {
            const state = cell(start);

            return [state.current, (value: unknown) => (state.current = value)];
        },
        useLayoutEffect: (run: Effect['run'], deps?: unknown[]) =>
            react.layoutEffects.push({ run, deps }),
        useEffect: (run: Effect['run'], deps?: unknown[]) =>
            react.effects.push({ run, deps }),
    };
});

const TOKENS: Record<string, string> = {
    '--time-move': '320ms',
    '--time-settle': '420ms',
    '--time-moment': '1200ms',
    '--ease-settle': 'ease',
};

type Box = { x: number; y: number; width: number; height: number };
type Movement = {
    on: Thing;
    keyframes: unknown;
    /** When it starts and ends, in milliseconds after the position was drawn. */
    start: number;
    end: number;
    isRunning: boolean;
    finish: () => void;
    onfinish?: () => void;
};

let movements: Movement[] = [];
/** The copies that lie in the page. */
let copies: Thing[] = [];
let isReduced = false;
const tab = { hidden: false, elementFromPoint: () => null };

/** An element with what can be found in it, by selector. */
class Thing {
    style: Record<string, string> = {};
    dataset: Record<string, string> = {};
    className = '';
    textContent = '';
    inert = false;
    isConnected = true;
    ownerDocument = tab;
    offsetWidth: number;
    offsetHeight: number;

    constructor(
        private box: Box = { x: 0, y: 0, width: 10, height: 10 },
        public inside: Record<string, Thing | Thing[]> = {},
        public around: Record<string, Thing> = {},
    ) {
        this.offsetWidth = box.width;
        this.offsetHeight = box.height;
    }

    getBoundingClientRect() {
        const { x, y, width, height } = this.box;

        return {
            ...this.box,
            left: x,
            top: y,
            right: x + width,
            bottom: y + height,
        };
    }
    querySelectorAll(selector: string) {
        return [this.inside[selector] ?? []].flat();
    }
    querySelector(selector: string) {
        return this.querySelectorAll(selector)[0] ?? null;
    }
    closest(selector: string) {
        return this.around[selector] ?? null;
    }
    cloneNode() {
        return new Thing(this.box, this.inside);
    }
    contains() {
        return true;
    }
    getAttributeNames() {
        return [];
    }
    setAttribute() {}
    scrollBy() {}
    after() {}
    append(thing: Thing) {
        copies.push(thing);
    }
    remove() {
        copies = copies.filter((copy) => copy !== this);
    }
    getAnimations() {
        return movements.filter(
            ({ on, isRunning }) => on === this && isRunning,
        );
    }
    animate(
        keyframes: unknown,
        { duration, delay = 0 }: { duration: number; delay?: number },
    ) {
        const movement: Movement = {
            on: this,
            keyframes,
            start: delay,
            end: delay + duration,
            isRunning: true,
            finish: () => {
                movement.isRunning = false;
                movement.onfinish?.();
            },
        };

        movements.push(movement);

        return movement;
    }
}

const at = (x: number, y: number, inside = {}, around = {}) =>
    new Thing({ x, y, width: 40, height: 40 }, inside, around);

const BOARD = new Thing({ x: 0, y: 100, width: 800, height: 500 });
const ROUTE = at(300, 300, {}, { '[data-board]': BOARD });
const PIECES = [at(300, 300), at(310, 300), at(320, 300)];
const RINGS = [at(0, 0), at(100, 0), at(200, 0)];
const HELD = [at(200, 700), at(240, 700)];
/** How many tickets the stack hides. */
const MORE = at(0, 700);
const LETTER = at(0, 700);
const TICKET = at(0, 700, { '[data-letter]': LETTER });

/** A page on which everything is seen. */
const everything = () => ({
    '[data-lamp="seat-0"]': at(0, 0),
    '[data-lamp="seat-1"]': at(100, 0),
    '[data-lamp="seat-2"]': at(200, 0),
    '[data-lamp="seat-0"] [data-ring]': RINGS[0],
    '[data-lamp="seat-1"] [data-ring]': RINGS[1],
    '[data-lamp="seat-0"] [data-score]': at(0, 0),
    '[data-lamp="seat-1"] [data-score]': at(100, 0),
    '[data-lamp="hand"] > li': HELD,
    '[data-pile="2"]': at(900, 300),
    '[data-pile="cards"]': at(900, 200),
    '[data-route="a-b"]': ROUTE,
    '[data-route="a-b"] [data-piece]': PIECES,
    '[data-tickets] [data-more]': MORE,
    '[data-ticket="t1"]': TICKET,
});

let page: Thing;
let hook: ReturnType<typeof useTableEffects>;

/** What React does when something has changed. The board hands over its falling pieces before the effects of the page. */
function draw(falling: Thing[] = [], isSettled = true) {
    react.next = 0;
    react.layoutEffects = [];
    react.effects = [];
    hook = useTableEffects({
        current: page as unknown as HTMLElement,
    });

    hook.drop(
        falling.map((element) => ({
            element: element as unknown as Element,
            from: { opacity: 0 },
        })),
    );
    [...react.layoutEffects, ...react.effects]
        // Effects without dependencies run every time, and the others only when the page comes.
        .filter(({ deps }) => deps === undefined)
        .forEach(({ run }) => run());

    if (isSettled) {
        vi.advanceTimersByTime(0);
    }
}

const seated = {
    legalActions: [],
    view: { activeSeat: 1 },
};

function game({
    view,
    ...rest
}: Partial<Omit<GameData, 'view'>> & {
    view?: Partial<GameData['view']>;
} = {}): GameData {
    return {
        version: 1,
        legalActions: [{ kind: 'draw_blind' }],
        completedTripIds: [],
        events: [{ sequence: 1, type: 'passed', data: { seat: 2 } }],
        results: null,
        ...rest,
        view: {
            seat: 0,
            phase: 'choose_action',
            activeSeat: 0,
            faceUp: ['1', '2', '3', '4', '5'],
            ...view,
        },
    } as unknown as GameData;
}

function after(
    happened: [string, object][],
    more: Parameters<typeof game>[0] = {},
): GameData {
    return game({
        version: 2,
        ...more,
        events: happened.map(([type, data], index) => ({
            sequence: index + 2,
            type,
            data,
        })) as unknown as GameData['events'],
    });
}

const CLAIM: [string, object] = [
    'route_claimed',
    { seat: 1, routeId: 'a-b', points: 7 },
];
const TOOK: [string, object] = ['face_up_card_drawn', { seat: 1, type: '3' }];
const DREW: [string, object] = ['blind_card_drawn', { seat: 1 }];
const LAST_ROUND: [string, object] = ['last_round_started', { seat: 1 }];

const running = () => movements.filter(({ isRunning }) => isRunning);
const movementsOf = (...things: Thing[]) =>
    movements.filter(({ on }) => things.includes(on));
const texts = () => copies.map(({ textContent }) => textContent);

beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('matchMedia', () => ({ matches: isReduced }));
    vi.stubGlobal('getComputedStyle', () => ({
        getPropertyValue: (name: string) => TOKENS[name] ?? '',
    }));
    vi.stubGlobal('document', { createElement: () => new Thing() });
    movements = [];
    copies = [];
    isReduced = false;
    tab.hidden = false;
    react.cells = [];
    page = new Thing(undefined, everything());
    draw();
});

afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
});

describe('the turn', () => {
    it('lands the ring on the seat that is to act, and does not move your hand', () => {
        hook.play(game(), after([], seated));
        draw();

        expect(movementsOf(RINGS[1])).toHaveLength(1);
        expect(movements).toHaveLength(1);
    });

    it('lands the ring on your seat and lets the cards of your hand rise once', () => {
        hook.play(game(seated), after([DREW]));
        draw();

        expect(movementsOf(RINGS[0])).toMatchObject([{ start: 0 }]);
        expect(movementsOf(...HELD)).toMatchObject([
            { start: 0, end: 420 },
            { start: 0, end: 420 },
        ]);
    });
});

describe('what others did', () => {
    it('moves in the order of the events, 60 ms apart, with the points after the pieces', () => {
        hook.play(game(), after([TOOK, CLAIM, DREW], seated));
        draw(PIECES);

        const copied = movements
            .filter(({ on }) => copies.includes(on))
            .map(({ start }) => start);

        expect(movementsOf(...PIECES).map(({ start }) => start)).toEqual([
            60, 120, 180,
        ]);
        expect(copied).toEqual([0, 660, 300]);
        expect(texts()).toEqual(['', '+7', '']);
    });

    it('goes to their seat', () => {
        hook.play(game(), after([TOOK, CLAIM], seated));
        draw(PIECES);

        expect(
            copies.map(
                ({ style }) =>
                    `${parseFloat(style.left)},${parseFloat(style.top)}`,
            ),
        ).toEqual(['900,300', '315,315']);
        expect(
            movements
                .filter(({ on }) => copies.includes(on))
                .map(({ keyframes }) => keyframes),
        ).toMatchObject([
            { translate: ['0 0', '-800px -300px'] },
            { translate: ['0 0', '-200px -300px'] },
        ]);
    });

    it('is left out where an element is missing, and the rest moves', () => {
        const {
            '[data-pile="2"]': _place,
            '[data-lamp="seat-1"] [data-ring]': _ring,
            ...rest
        } = everything();
        page = new Thing(undefined, rest);
        draw();

        hook.play(game(), after([TOOK, CLAIM], seated));
        draw(PIECES);

        expect(texts()).toEqual(['+7']);
        expect(movementsOf(...PIECES)).toHaveLength(3);
    });

    it('brings no points from a route outside the part of the board that is seen', () => {
        page.inside['[data-route="a-b"]'] = at(
            300,
            601,
            {},
            { '[data-board]': BOARD },
        );
        hook.play(game(), after([CLAIM], seated));
        draw(PIECES);

        expect(copies).toHaveLength(0);
        expect(movementsOf(...PIECES)).toHaveLength(3);
    });
});

describe('a completed trip', () => {
    const completed = { completedTripIds: ['t1'] };

    it('lands its brass letter', () => {
        hook.play(game(), after([], completed));
        draw([], false);

        expect(movementsOf(LETTER)).toMatchObject([{ start: 0, end: 420 }]);
    });

    it('gives its ticket lamp light, or the number of hidden tickets when it is not in sight', () => {
        const ticket = vi.spyOn(TICKET, 'append');
        const more = vi.spyOn(MORE, 'append');

        hook.play(game(), after([], completed));
        draw();

        expect([ticket.mock.calls.length, more.mock.calls.length]).toEqual([
            1, 0,
        ]);
        // The tickets around it stay as they are.
        expect(copies[0].className).toContain('inset_');

        delete page.inside['[data-ticket="t1"]'];
        hook.play(game(), after([], completed));
        draw();

        expect([ticket.mock.calls.length, more.mock.calls.length]).toEqual([
            1, 1,
        ]);
        expect(copies).toHaveLength(1);
    });

    it('gives none when the last round begins, but is told', () => {
        const { tripIds } = hook.play(game(), after([LAST_ROUND], completed));
        draw();

        expect(copies).toHaveLength(0);
        expect(movementsOf(LETTER)).toHaveLength(0);
        expect(tripIds).toEqual(['t1']);
        expect(hook.isLastRoundLit).toBe(true);
    });
});

describe('the last round', () => {
    it('lights the table for one moment', () => {
        hook.play(game(), after([LAST_ROUND], seated));
        draw();

        vi.advanceTimersByTime(1199);
        draw();
        expect(hook.isLastRoundLit).toBe(true);

        vi.advanceTimersByTime(1);
        draw();
        expect(hook.isLastRoundLit).toBe(false);
    });

    it('is not lit any more when something new comes, or when you send a move', () => {
        const lastRound = after([LAST_ROUND], seated);

        for (const goOn of [
            () => hook.play(lastRound, game({ version: 3 })),
            () => hook.end(),
        ]) {
            hook.play(game(), lastRound);
            draw();
            expect(hook.isLastRoundLit).toBe(true);

            goOn();
            draw();
            expect(hook.isLastRoundLit).toBe(false);
        }
    });
});

describe('the result', () => {
    const over = after([CLAIM, ['game_finished', []]], {
        results: [{ completedTripIds: ['t1'] }] as SeatResult[],
        completedTripIds: ['t1'],
        view: { phase: 'finished', activeSeat: null },
    });

    /** Five seats that share the first place, each with points for trips and the bonus. */
    function showSheet() {
        const total = at(700, 300);
        const block = new Thing(undefined, { '[data-total]': total });
        const points = Array.from({ length: 10 }, (_, index) => {
            const thing = at(400, 200 + index, {}, { li: block });

            thing.dataset.points = String(index + 1);

            return thing;
        });

        page.inside['[data-lamp="result"]'] = new Thing(
            { x: 100, y: 100, width: 700, height: 600 },
            {
                '[data-brass]': Array.from({ length: 5 }, () => at(120, 200)),
                '[data-points]': points,
            },
        );
    }

    it('has only its own movement, which has ended before the flight opens', () => {
        hook.play(game(), over);
        showSheet();
        draw(PIECES);

        const last = Math.max(...movements.map(({ end }) => end));

        expect(movements).toHaveLength(15);
        expect(movementsOf(...PIECES)).toHaveLength(0);
        expect(texts()).toEqual(
            Array.from({ length: 10 }, (_, index) => `+${index + 1}`),
        );
        expect(last).toBeLessThanOrEqual(1200.001);
        expect(last).toBeLessThan(AUTO_OPEN);

        movements.forEach(({ finish }) => finish());
        expect(copies).toHaveLength(0);
    });

    it('plays nothing when the sheet is closed and opened again, or when the page opens with it', () => {
        showSheet();
        draw();
        draw();

        expect(movements).toHaveLength(0);
    });

    it('brings no points out of the part of the sheet that is not seen', () => {
        hook.play(game(), over);
        showSheet();
        (page.inside['[data-lamp="result"]'] as Thing).inside['[data-points]'] =
            [
                at(
                    400,
                    900,
                    {},
                    {
                        li: new Thing(undefined, {
                            '[data-total]': at(700, 890),
                        }),
                    },
                ),
            ];
        draw();

        expect(copies).toHaveLength(0);
    });
});

it('leaves no copy and no movement when a new position comes in the middle', () => {
    hook.play(
        game(seated),
        after([TOOK, CLAIM, DREW], { completedTripIds: ['t1'] }),
    );
    draw(PIECES);

    // Two cards, the points and the light of the ticket.
    expect(copies).toHaveLength(4);
    expect(running().length).toBeGreaterThan(5);

    hook.play(after([]), game({ version: 3 }));

    expect(copies).toHaveLength(0);
    expect(
        running().filter(({ on }) =>
            [...PIECES, ...HELD, ...RINGS].includes(on),
        ),
    ).toHaveLength(0);
});

it('waits for its own position, also when React runs the effects of the one before it late', () => {
    const late = react.effects.filter(({ deps }) => deps === undefined);

    hook.play(game(), after([TOOK], seated));
    late.forEach(({ run }) => run());
    draw();

    expect(movementsOf(RINGS[1])).toHaveLength(1);
    expect(copies).toHaveLength(1);
});

it('brings your card from a deck on its side turned a quarter, with its back drawn for a card that stands', () => {
    const lines = { removeAttribute: vi.fn() };
    const drawing = Object.assign(at(0, 0), { firstElementChild: lines });
    const redraw = vi.spyOn(drawing, 'setAttribute');
    const side = at(0, 0, { svg: drawing });
    const deck = { x: 900, y: 200, width: 84, height: 60 };

    page.inside['[data-action="0"] > *'] = new Thing(deck, {
        '[data-side]': side,
    });
    page.inside['[data-card="5"]'] = new Thing(
        { x: 200, y: 700, width: 120, height: 168 },
        { '[data-side]': at(0, 0) },
        { ul: new Thing() },
    );

    hook.play(
        game(),
        after([['blind_card_drawn', { seat: 0, type: '5' }]], seated),
        0,
    );
    draw();

    expect(movementsOf(...copies)).toMatchObject([
        { keyframes: [{ scale: 0.5, rotate: '-90deg' }] },
    ]);
    expect(redraw.mock.calls).toEqual([['viewBox', '0 0 50 70']]);
    expect(lines.removeAttribute.mock.calls).toEqual([['transform']]);
});

describe('two positions before the page is drawn', () => {
    const FIRST = at(1000, 300);
    const events: [string, object][] = [
        ['face_up_card_drawn', { seat: 0, type: '2' }],
        ['row_filled', { faceUp: ['1', '3', '4', '5', '8'] }],
        LAST_ROUND,
        TOOK,
    ];
    const before = game({
        legalActions: [{ kind: 'draw_face_up', index: 1 }],
    });
    const yours = after(events.slice(0, 3));
    const theirs = after(events, {
        ...seated,
        version: 3,
        completedTripIds: ['t1'],
    });

    beforeEach(() => {
        page.inside['[data-pile="1"]'] = FIRST;
        page.inside['[data-action="0"] > *'] = FIRST;
        page.inside['[data-card="2"]'] = at(200, 700, {}, { ul: new Thing() });
    });

    it('are played as one, from what the page shows', () => {
        hook.play(before, yours, 0);
        hook.play(yours, theirs);
        draw();

        // Your card to your hand, and theirs from the place it had on the page.
        expect(copies.map(({ style }) => parseFloat(style.left))).toEqual([
            200, 900,
        ]);
        expect(hook.isLastRoundLit).toBe(true);
    });

    it('are each told once', () => {
        const first = hook.play(before, {
            ...yours,
            completedTripIds: ['t1'],
        });
        const second = hook.play(
            { ...yours, completedTripIds: ['t1'] },
            theirs,
        );

        expect(first.tripIds).toEqual(['t1']);
        expect(second.tripIds).toEqual([]);
    });
});

it('never starts what was ended after it was drawn, but before it was measured', () => {
    hook.play(game(), after([TOOK, CLAIM], seated));
    draw([], false);
    hook.end();
    vi.advanceTimersByTime(0);

    expect(copies).toHaveLength(0);
});

it('leaves no copy and no movement when the page goes', () => {
    const leave = react.effects
        .filter(({ deps }) => deps?.length === 0)
        .map(({ run }) => run());

    hook.play(game(), after([TOOK, CLAIM], seated));
    draw(PIECES);
    expect(copies).toHaveLength(2);

    leave.forEach((goAway) => goAway?.());

    expect(copies).toHaveLength(0);
    expect(running().filter(({ on }) => PIECES.includes(on))).toHaveLength(0);
});

it('never starts what was ended before it was drawn', () => {
    hook.play(game(), after([TOOK], seated));
    hook.end();
    draw();

    expect(movements).toHaveLength(0);
});

it('makes no copies in a hidden tab', () => {
    tab.hidden = true;
    hook.play(game(), after([TOOK, CLAIM, DREW], seated));
    draw(PIECES);

    expect(copies).toHaveLength(0);
});

it('moves nothing with reduced motion, and does not light the last round', () => {
    isReduced = true;
    hook.play(
        game(seated),
        after([TOOK, CLAIM, DREW, LAST_ROUND], { completedTripIds: ['t1'] }),
    );
    draw(PIECES);

    expect(movements).toHaveLength(0);
    expect(copies).toHaveLength(0);
    expect(hook.isLastRoundLit).toBe(false);
});

it('drops pieces in turn also when nothing new has happened, as when the board shows again', () => {
    draw(PIECES);

    expect(movementsOf(...PIECES).map(({ start }) => start)).toEqual([
        0, 60, 120,
    ]);
});
