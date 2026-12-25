import { createElement, isValidElement } from 'react';
import type { ReactElement, ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, describe, expect, it, vi } from 'vite-plus/test';
import type { Payment } from '@/lib/game';
import { setLocaleFrom } from '@/lib/i18n';
import type { GameData, GameMap, LegalAction, Rules } from '@/types/game';
import { RouteSlip } from './routes-panel';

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

    return {
        route: map.routes.find(({ id }) => id === routeId)!,
        game,
        map,
        rules,
        moves: { pending, send },
        chosen,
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

    return isWanted(node)
        ? (node as unknown as ReactElement<Props>)
        : findElement(node.props.children, isWanted);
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
            ({ props }) => 'aria-label' in props,
        )!;

        cross.props.onClick();
        expect(onClose).toHaveBeenCalledOnce();
    });
});
