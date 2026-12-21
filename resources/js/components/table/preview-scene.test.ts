import { expect, it } from 'vite-plus/test';
import { lampOver, playTurn, turnText, WAITING, YOU } from './preview-scene';
import type { Step, Turn } from './preview-scene';

function after(...steps: Step[]): Turn {
    return steps.reduce(playTurn, WAITING);
}

const YOURS: Step = { do: 'start', seat: YOU };
const PICK: Step = { do: 'pick', card: 'ferry' };
const SEND: Step = { do: 'send', refusal: null };
const REFUSED: Step = { do: 'send', refusal: 'Too many moves' };

it('moves the lamp through a short turn, and says the same in text', () => {
    const seen = [
        after(),
        after(YOURS),
        after(YOURS, PICK),
        after(YOURS, PICK, SEND),
        after(YOURS, PICK, SEND, { do: 'answer' }),
    ].map((turn) => [turnText(turn), lampOver(turn)]);

    expect(seen).toEqual([
        ["Anna's turn", { target: 'seat-4', pool: 'object', isDown: false }],
        ['Your turn', { target: 'hand', pool: 'area', isDown: false }],
        ['Your turn', { target: 'open-ferry', pool: 'object', isDown: true }],
        ['Your turn', { target: 'open-ferry', pool: 'object', isDown: true }],
        [
            'You took the ferry',
            { target: 'hand', pool: 'object', isDown: false },
        ],
    ]);
});

it('keeps the choice when the move is refused, until it is let go', () => {
    const refused = after(YOURS, PICK, REFUSED, { do: 'answer' });

    expect(refused).toMatchObject({
        picked: 'ferry',
        sent: null,
        refusal: 'Too many moves',
    });
    expect(lampOver(refused)?.isDown).toBe(true);
    expect(playTurn(refused, { do: 'cancel' })).toEqual(after(YOURS));
    expect(playTurn(refused, SEND).refusal).toBeNull();
});

it('changes nothing else while a move is being sent', () => {
    const sending = after(YOURS, PICK, SEND);
    const steps: Step[] = [
        { do: 'start', seat: 1 },
        { do: 'pick', card: 'bike' },
        { do: 'cancel' },
        REFUSED,
    ];

    for (const step of steps) {
        expect(playTurn(sending, step)).toBe(sending);
    }
});

it('lets a card go when it is pressed again, and takes another one instead', () => {
    expect(after(YOURS, PICK, PICK)).toEqual(after(YOURS));
    expect(after(YOURS, PICK, { do: 'pick', card: 'bike' }).picked).toBe(
        'bike',
    );
});

it('takes no card out of turn, nor one that cannot be paid for', () => {
    expect(after(PICK)).toEqual(WAITING);
    expect(after(YOURS, { do: 'pick', card: '5' })).toEqual(after(YOURS));
    expect(after(YOURS, SEND)).toEqual(after(YOURS));

    const done = after(YOURS, PICK, SEND, { do: 'answer' });

    expect(playTurn(done, PICK)).toBe(done);
});
