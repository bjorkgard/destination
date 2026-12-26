import { createElement } from 'react';
import type { ComponentProps, ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, describe, expect, it, vi } from 'vite-plus/test';
import { setLocaleFrom } from '@/lib/i18n';
import type { GameData } from '@/types/game';
import { SeatFacts, Seats } from './seats';

/** A static render has no portal, so an open sheet would be drawn in its place. */
vi.mock('@radix-ui/react-dialog', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@radix-ui/react-dialog')>()),
    Portal: ({ children }: { children: ReactNode }) => children,
}));

type SeatView = GameData['view']['seats'][number];

/** A room game of you, Anna, Bo and Bot, in which Anna is to act and Bo starts. */
function game({
    view,
    ...rest
}: Partial<Omit<GameData, 'view'>> & {
    view?: Partial<GameData['view']>;
} = {}): GameData {
    return {
        isRoom: true,
        results: null,
        seats: ['Sven', 'Anna', 'Bo', 'Bot 1'].map((name, seat) => ({
            name,
            avatar: null,
            botLevel: seat === 3 ? 'easy' : null,
            heldByBot: false,
            left: false,
        })),
        ...rest,
        view: {
            seat: 0,
            phase: 'choose_action',
            activeSeat: 1,
            turnOrder: [2, 0, 1, 3],
            seats: [0, 1, 2, 3].map((seat) => ({
                carsLeft: 40 - seat,
                score: seat * 7,
                cardCount: seat + 1,
                tripCount: 2,
                claims: [],
            })),
            ...view,
        },
    } as unknown as GameData;
}

/** The same position with something else about one seat. */
function withSeat(
    seat: number,
    player: Partial<GameData['seats'][number]>,
    view: Partial<SeatView> = {},
): GameData {
    const position = game();

    return {
        ...position,
        seats: position.seats.with(seat, {
            ...position.seats[seat],
            ...player,
        }),
        view: {
            ...position.view,
            seats: position.view.seats.with(seat, {
                ...position.view.seats[seat],
                ...view,
            }),
        },
    };
}

/** The list items, by the seat in their data-lamp, in the order they lie. */
function seatsIn(position: GameData): { seat: number; html: string }[] {
    return renderToStaticMarkup(createElement(Seats, { game: position }))
        .split('<li')
        .slice(1)
        .map((html) => ({
            seat: Number(/data-lamp="seat-(\d)"/.exec(html)![1]),
            html,
        }));
}

const seatIn = (position: GameData, seat: number) =>
    seatsIn(position).find((each) => each.seat === seat)!.html;
const nameOf = (position: GameData, seat: number) =>
    /<button[^>]*aria-label="([^"]*)"/.exec(seatIn(position, seat))![1];

const starting = (...tripCounts: number[]) =>
    game({
        view: {
            phase: 'starting_trips',
            activeSeat: null,
            seats: tripCounts.map((tripCount) => ({
                carsLeft: 45,
                score: 0,
                cardCount: 4,
                tripCount,
                claims: [],
            })),
        },
    });

beforeAll(() =>
    setLocaleFrom({ locale: 'en', translations: { locale: 'en', texts: {} } }),
);

describe('the seats', () => {
    it('start with yours, and then follow the turn order', () => {
        expect(seatsIn(game()).map(({ seat }) => seat)).toEqual([0, 1, 3, 2]);
    });

    it('say all that they show', () => {
        expect(nameOf(game(), 2)).toBe('Bo, 14 points, 38 cars, 3 cards');
        expect(nameOf(game(), 1)).toBe(
            'Anna, Choosing, 7 points, 39 cars, 2 cards',
        );
    });

    it('are one stop for the Tab key', () => {
        const stops = seatsIn(game()).map(
            ({ html }) => /tabindex="(-?\d)"/.exec(html)![1],
        );

        expect(stops).toEqual(['0', '-1', '-1', '-1']);
    });

    it('mark the active one, and none after the end', () => {
        const active = (position: GameData) =>
            seatsIn(position)
                .filter(({ html }) => html.includes('aria-current="true"'))
                .map(({ seat }) => seat);

        expect(active(game())).toEqual([1]);
        expect(active(game({ view: { activeSeat: null } }))).toEqual([]);
        expect(seatIn(game(), 1)).toContain('data-acting="true"');
        expect(seatIn(game(), 0)).not.toContain('data-acting="true"');
    });

    it('have the brass ring as an object of its own, only on who is to act', () => {
        expect(
            seatsIn(game())
                .filter(({ html }) => html.includes('data-ring'))
                .map(({ seat }) => seat),
        ).toEqual([1]);
    });

    it('mark who is choosing and who is ready while first trips are chosen', () => {
        const position = starting(2, 0, 3, 0);

        expect(nameOf(position, 0)).toContain('Sven, Ready,');
        expect(nameOf(position, 1)).toContain('Anna, Choosing,');
        expect(seatIn(position, 2)).toContain('lucide-check');
        expect(seatIn(position, 2)).not.toContain('data-acting="true"');
        expect(seatIn(position, 3)).not.toContain('lucide-check');
        expect(seatIn(position, 3)).toContain('data-acting="true"');
        expect(seatIn(game(), 2)).not.toContain('lucide-check');
    });

    it('show that a player is away or has left', () => {
        const away = withSeat(1, { heldByBot: true });
        const left = withSeat(1, { heldByBot: true, left: true });

        expect(nameOf(away, 1)).toContain('Anna, Bot is playing, Choosing,');
        expect(nameOf(left, 1)).toContain('Anna, Left. Bot is playing,');
        expect(seatIn(away, 1)).toContain('lucide-bot');
        expect(seatIn(game(), 3)).not.toContain('lucide-bot');
    });

    it.each([
        ['another player with 5 cars', 1, 5, true],
        ['another player with 6 cars', 1, 6, false],
        ['you with 5 cars', 0, 5, false],
    ])('put the cars of %s on a badge or not', (_, seat, carsLeft, isBadge) => {
        expect(
            seatIn(withSeat(seat, {}, { carsLeft }), seat).includes(
                'bg-enamel-white',
            ),
        ).toBe(isBadge);
    });

    it('show the final score when the game is over', () => {
        const results = [31, 22, 13, -4].map((score) => ({ score }));

        expect(
            nameOf(game({ results: results as GameData['results'] }), 3),
        ).toContain('−4 points');
    });
});

describe('the sheet of a seat', () => {
    const facts = (
        position: GameData,
        seat: ComponentProps<typeof SeatFacts>['seat'],
    ) =>
        renderToStaticMarkup(
            createElement(SeatFacts, { game: position, seat }),
        ).replaceAll(/<svg.*?<\/svg>/g, '');

    it('has the avatar, and the points, cars, cards and trips', () => {
        const text = facts(game(), 1).replaceAll(/<[^>]*>/g, ' ');

        expect(text.split(/\s{2,}/).filter(Boolean)).toEqual([
            'A',
            '7 points',
            '39 cars',
            '2 cards',
            '2 trips',
        ]);
    });

    it('says who plays', () => {
        expect(facts(game(), 3)).toContain('Easy bot');
        expect(facts({ ...game(), isRoom: false }, 3)).toContain('>Easy<');
        expect(
            facts(withSeat(1, { heldByBot: true, left: true }), 1),
        ).toContain('Left. Bot is playing');
    });
});
