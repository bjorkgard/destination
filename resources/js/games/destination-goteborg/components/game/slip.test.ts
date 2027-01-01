import { createElement, isValidElement } from 'react';
import type { ReactElement, ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, describe, expect, it, vi } from 'vite-plus/test';
import { paymentsFor } from '@/lib/game';
import type { Payment } from '@/lib/game';
import { setLocaleFrom } from '@/lib/i18n';
import type { GameData, GameMap, LegalAction, Rules } from '@/types/game';
import {
    DrawTripsSlip,
    KeepTripsSlip,
    PassSlip,
    RouteSlip,
    SlipPaper,
    payingTypes,
    selectedPayment,
} from './slip';

beforeAll(() =>
    setLocaleFrom({ locale: 'en', translations: { locale: 'en', texts: {} } }),
);

const rules: Rules = {
    routePoints: { 1: 2, 3: 9 },
    closedParallelSeats: 3,
    longestRouteBonus: 10,
    lastRoundCars: 3,
};

const map: GameMap = {
    stations: [
        { id: 'a', name: 'Alfa', x: 100, y: 100 },
        { id: 'b', name: 'Beta', x: 300, y: 100 },
    ],
    routes: [
        {
            id: 'a-b-a',
            from: 'a',
            to: 'b',
            length: 3,
            type: '3',
            parallel: 'a-b-b',
        },
        {
            id: 'a-b-b',
            from: 'a',
            to: 'b',
            length: 3,
            type: null,
            parallel: 'a-b-a',
        },
        {
            id: 'single',
            from: 'a',
            to: 'b',
            length: 1,
            type: '4',
            parallel: null,
        },
    ],
    trips: [],
};

/** Two ways to pay, whose places in the list of legal actions are 1 and 2. */
const twoWays: LegalAction[] = [
    { kind: 'draw_blind' },
    { kind: 'claim_route', routeId: 'a-b-a', type: '3', taxis: 0 },
    { kind: 'claim_route', routeId: 'a-b-a', type: '3', taxis: 1 },
];

const withTaxi: Payment = { action: 9, type: '3', taxis: 1 };

type SlipOptions = {
    routeId?: string;
    seats?: number;
    legalActions?: LegalAction[];
    chosen?: Payment | null;
    pending?: number | null;
    onChoose?: (payment: Payment) => void;
    send?: (action: number) => void;
};

function slipProps({
    routeId = 'a-b-a',
    seats = 2,
    legalActions = twoWays,
    chosen = null,
    pending = null,
    onChoose = () => {},
    send = () => {},
}: SlipOptions): Parameters<typeof RouteSlip>[0] {
    const game: GameData = {
        id: 'game',
        channel: null,
        isRoom: false,
        version: 2,
        status: 'playing',
        deadline: null,
        serverTime: '2026-12-14T12:00:00.000000Z',
        missedTurns: 0,
        isAccountSeat: false,
        seats: Array.from({ length: seats }, (_, seat) => ({
            name: `Player ${seat}`,
            avatar: null,
            botLevel: null,
            heldByBot: false,
            left: false,
        })),
        legalActions,
        completedTripIds: [],
        events: [],
        results: null,
        flight: null,
        flightToken: null,
        view: {
            seat: 0,
            phase: 'choose_action',
            activeSeat: 0,
            turnOrder: Array.from({ length: seats }, (_, seat) => seat),
            turnsLeft: null,
            faceUp: [],
            deckCount: 10,
            discardCount: 0,
            tripDeckCount: 10,
            cards: ['3', '3', '3', 'taxi'],
            trips: [],
            offeredTrips: [],
            seats: Array.from({ length: seats }, () => ({
                carsLeft: 45,
                score: 0,
                cardCount: 4,
                tripCount: 2,
                claims: [],
            })),
        },
    };

    const payments = paymentsFor(legalActions, routeId, game.view.cards);

    return {
        route: map.routes.find(({ id }) => id === routeId)!,
        game,
        map,
        rules,
        moves: { pending, send },
        payments,
        payment: selectedPayment(payments, chosen),
        onChoose,
        onClose: () => {},
    };
}

function slip(options: SlipOptions = {}): string {
    return renderToStaticMarkup(createElement(RouteSlip, slipProps(options)));
}

/** Chooses in the field as React would. */
function choose(options: SlipOptions, value: string): void {
    const field = findElement<{
        onChange: (event: { target: { value: string } }) => void;
    }>(RouteSlip(slipProps(options)), ({ type }) => type === 'select')!;

    field.props.onChange({ target: { value } });
}

/** Presses the button that claims the route, as TactileButton would. */
function claim(options: SlipOptions): void {
    const button = findElement<{ onClick: () => void }>(
        RouteSlip(slipProps(options)),
        ({ props }) => 'data-action' in props,
    )!;

    button.props.onClick();
}

function findElement<Props>(
    node: ReactNode,
    isWanted: (element: ReactElement<{ children?: ReactNode }>) => boolean,
): ReactElement<Props> | undefined {
    if (Array.isArray(node)) {
        return node
            .map((child) => findElement<Props>(child, isWanted))
            .find((found) => found !== undefined);
    }

    if (!isValidElement<{ children?: ReactNode }>(node)) {
        return undefined;
    }

    if (isWanted(node)) {
        return node as unknown as ReactElement<Props>;
    }

    return findElement(node.props.children, isWanted) ?? findInside(node);

    /** The parts of the slip have no hooks, so they can be called as they are. */
    function findInside({ type, props }: ReactElement) {
        return typeof type === 'function'
            ? findElement<Props>(
                  (type as (props: unknown) => ReactNode)(props),
                  isWanted,
              )
            : undefined;
    }
}

describe('the slip of a route', () => {
    it('has the name and the facts', () => {
        expect(slip()).toContain('Alfa – Beta');
        expect(slip()).toContain('Line 3 · 3 cars · 9 points');
    });

    it.each([
        [3, 'Two parallel routes. Only one can be claimed.'],
        [4, 'Two parallel routes. You may claim only one.'],
    ])('tells the rule for parallel routes with %d players', (seats, text) => {
        expect(slip({ seats })).toContain(text);
        expect(slip({ seats }).match(/Two parallel routes/g)).toHaveLength(1);
    });

    it('says nothing about parallel routes for a single one', () => {
        expect(slip({ routeId: 'single' })).not.toContain('parallel');
    });

    it('writes one way to pay as text', () => {
        const html = slip({ legalActions: twoWays.slice(0, 2) });

        expect(html).toContain('Pay with 3 × Line 3');
        expect(html).not.toContain('<select');
        expect(html).toContain('data-action="1"');
    });

    it('has a field with a name for several ways to pay, with the first one chosen', () => {
        const html = slip();

        expect(html).toMatch(/<select[^>]* aria-label="Pay with"/);
        expect(html.match(/<option.*?<\/option>/g)).toEqual([
            '<option value="3-0" selected="">3 × Line 3</option>',
            '<option value="3-1">2 × Line 3 + 1 taxi</option>',
        ]);
        expect(html).toContain('data-action="1"');
    });

    it.each(['table-board', 'table-column'])(
        'has the field over the button in the narrow column of %s, at every width',
        (layout) => {
            const field = /<div class="([^"]*)"><div[^>]*><select/;

            expect(field.exec(slip())![1].split(' ')).toEqual(
                expect.arrayContaining([
                    `${layout}:flex-col`,
                    `${layout}:items-stretch`,
                ]),
            );
        },
    );

    // The closed field cuts its own text on a phone on its side.
    it('writes the chosen payment over the field, where it can take two lines', () => {
        expect(slip({ chosen: withTaxi })).toMatch(
            /<span[^>]*data-payment=""[^>]*aria-hidden="true"[^>]*>2 × Line 3 \+ 1 taxi<\/span>/,
        );
    });

    it('follows the chosen payment with the action of its button, also after its number has changed', () => {
        const html = slip({ chosen: withTaxi });

        expect(html).toContain('<option value="3-1" selected="">');
        expect(html).toContain('data-action="2"');
        expect(html).not.toContain('data-action="1"');
    });

    it('goes back to the first payment when the chosen one is no longer possible', () => {
        expect(
            slip({ legalActions: twoWays.slice(0, 2), chosen: withTaxi }),
        ).toContain('data-action="1"');
    });

    it('tells which payment was chosen, but not while a move is being sent', () => {
        const onChoose = vi.fn();

        choose({ onChoose, pending: 1 }, '3-1');
        expect(onChoose).not.toHaveBeenCalled();

        choose({ onChoose }, '3-1');
        expect(onChoose).toHaveBeenCalledExactlyOnceWith({
            action: 2,
            type: '3',
            taxis: 1,
        });
    });

    it('sends the first payment until another one is chosen, and then that one', () => {
        const send = vi.fn();

        claim({ send });
        expect(send).toHaveBeenLastCalledWith(1);

        claim({ send, chosen: withTaxi });
        expect(send).toHaveBeenLastCalledWith(2);
    });

    it('disables the button while any move is being sent', () => {
        const button = (pending: number | null) =>
            slip({ pending }).match(/<button[^>]*data-action[^>]*>/)![0];

        expect(button(null)).not.toContain('aria-disabled');
        // Drawing a card, so the button is not busy with a move of its own.
        expect(button(0)).toContain('aria-disabled="true"');
    });

    it('says why a route cannot be claimed, and has no button for it', () => {
        const html = slip({ legalActions: [] });

        expect(html).toContain('You need 3 Line 3 cards.');
        expect(html).not.toContain('data-action');
        expect(html).not.toContain('Claim the route');
    });

    it('disables the cross while a move is being sent', () => {
        const cross = (pending: number | null) =>
            slip({ pending }).match(/<button[^>]*aria-label="Close"[^>]*>/)![0];

        expect(cross(null)).not.toContain('aria-disabled');
        expect(cross(1)).toContain('aria-disabled="true"');
    });

    it('closes with the cross', () => {
        const onClose = vi.fn();
        const cross = findElement<{ onClick: () => void }>(
            RouteSlip({ ...slipProps({}), onClose }),
            ({ props }) => 'data-close' in props,
        )!;

        cross.props.onClick();
        expect(onClose).toHaveBeenCalledOnce();
    });
});

describe('what a payment takes from the hand', () => {
    it.each<[string, Pick<Payment, 'type' | 'taxis'>, string[]]>([
        ['cards of one type', { type: '3', taxis: 0 }, ['3']],
        ['cards and taxis', { type: '3', taxis: 1 }, ['3', 'taxi']],
        ['only taxis', { type: null, taxis: 3 }, ['taxi']],
    ])('is %s', (_, payment, types) => {
        expect(payingTypes(payment)).toEqual(types);
    });
});

describe('the slip for drawing trips', () => {
    const drawTrips: LegalAction[] = [
        { kind: 'draw_blind' },
        { kind: 'draw_trips' },
    ];
    const markup = (pending: number | null = null) =>
        renderToStaticMarkup(
            createElement(DrawTripsSlip, {
                game: slipProps({ legalActions: drawTrips }).game,
                moves: { pending, send: () => {} },
                onClose: () => {},
            }),
        );

    it('says what it costs, and has the button with the action', () => {
        expect(markup()).toContain('Uses your whole turn');
        expect(markup()).toContain(
            'You must keep at least one trip. Missed trips take points away.',
        );
        expect(markup()).toMatch(/<button[^>]*data-action="1"/);
    });

    it('can be let go, but not while it is being sent', () => {
        const cross = (pending: number | null) =>
            markup(pending).match(/<button[^>]*aria-label="Close"[^>]*>/)![0];

        expect(cross(null)).not.toContain('aria-disabled');
        expect(cross(1)).toContain('aria-disabled="true"');
    });
});

describe('the slip for keeping trips', () => {
    const offered = ['t1', 't2', 't3'];
    const keep: LegalAction[] = [
        { kind: 'keep_trips', tripIds: ['t1', 't2'] },
        { kind: 'keep_trips', tripIds: ['t1', 't3'] },
        { kind: 'keep_trips', tripIds: ['t2', 't3'] },
        { kind: 'keep_trips', tripIds: offered },
    ];

    function markup(
        selectedTripIds: string[],
        guide?: { expected: number; hint: string },
    ): string {
        const { game } = slipProps({ legalActions: keep });

        return renderToStaticMarkup(
            createElement(KeepTripsSlip, {
                game: {
                    ...game,
                    view: {
                        ...game.view,
                        phase: 'starting_trips',
                        offeredTrips: offered,
                    },
                },
                selectedTripIds,
                moves: { pending: null, send: () => {}, guide },
            }),
        );
    }

    const button = (html: string) =>
        /<button([^>]*)>.*?([^<>]+)<\/span><\/button>/.exec(html)!;

    it('asks for more while too few are ticked, and sends nothing', () => {
        const html = markup(['t1']);
        const [, attributes, label] = button(html);

        expect(html).toMatch(/<strong>Choose at least 2<\/strong>/);
        expect(html).toContain('Completed trips add points.');
        expect(attributes).toContain('aria-disabled="true"');
        expect(attributes).not.toContain('data-action');
        expect(label).toBe('Keep 2 trips');
    });

    it.each([
        [['t3', 't1'], '1', 'Keep 2 trips'],
        [offered, '3', 'Keep 3 trips'],
    ])('keeps the ticked trips %j', (selected, action, name) => {
        const html = markup(selected);
        const [, attributes, label] = button(html);

        expect(html).not.toContain('Choose at least');
        expect(attributes).toContain(`data-action="${action}"`);
        expect(attributes).not.toContain('aria-disabled');
        expect(label).toBe(name);
    });

    it('takes only the trips that the guide asks for, and says which', () => {
        const guide = { expected: 0, hint: 'Tick A and B.' };

        expect(markup(['t1', 't3'], guide)).toContain('Tick A and B.');
        expect(markup(['t1', 't3'], guide)).not.toContain('data-action');
        expect(markup(['t1', 't2'], guide)).toContain('data-action="0"');
    });

    it('has no cross, as the trips must be chosen', () => {
        expect(markup([])).not.toContain('Close');
    });
});

describe('the slip for passing', () => {
    it('says why, and has only the button that passes', () => {
        const send = vi.fn();
        const props = { moves: { pending: null, send } };
        const html = renderToStaticMarkup(createElement(PassSlip, props));

        expect(html).toContain('There are no cards or trips to draw');
        expect(html.match(/<button/g)).toHaveLength(1);

        findElement<{ onClick: () => void }>(
            PassSlip(props),
            ({ props }) => 'data-action' in props,
        )!.props.onClick();
        expect(send).toHaveBeenCalledExactlyOnceWith(0);
    });
});

describe('the paper', () => {
    const paper = (message: string | null, children: string | null) =>
        renderToStaticMarkup(
            createElement(SlipPaper, { message, children }),
        ).replaceAll(/<[^>]*>/g, ' ');

    it('has a message on top of the slip', () => {
        expect(paper('message', 'slip')).toMatch(/message\s+slip/);
    });

    it("is only the lamp's slip when there is one", () => {
        const html = (children: string | null) =>
            renderToStaticMarkup(
                createElement(SlipPaper, { message: 'message', children }),
            );

        expect(html('slip')).toContain('data-lamp="slip"');
        expect(html(null)).not.toContain('data-lamp="slip"');
    });

    it('is marked with what the slip is about, so that another slip is a change', () => {
        const mark = (about?: string | null) =>
            /data-slip="([^"]*)"/.exec(
                renderToStaticMarkup(
                    createElement(SlipPaper, {
                        about,
                        message: 'message',
                        children: null,
                    }),
                ),
            )?.[1];

        expect(mark('a-b')).toBe('a-b');
        expect(mark(null)).toBe('');
    });
});
