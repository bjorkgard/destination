import { expect, it } from 'vite-plus/test';
import { playRound, START } from './preview-round';
import type { Round } from './preview-round';

function after(...steps: ('roll' | 'move')[]): Round {
    return steps.reduce(playRound, START);
}

it('moves the marker as far as the die shows, once for each roll', () => {
    const rolled = after('roll');

    expect(rolled.score).toBe(START.score);
    expect(after('roll', 'move')).toEqual({
        ...rolled,
        score: START.score + rolled.value!,
        isRolled: false,
    });
    expect(after('roll', 'move', 'move')).toEqual(after('roll', 'move'));
});

it('does not roll again before the marker has moved', () => {
    expect(after('roll', 'roll')).toEqual(after('roll'));
});

it('is another roll also when the number is the same', () => {
    const [first, second] = [after('roll'), after('roll', 'move', 'roll')];

    expect(second.value).toBe(first.value);
    expect(second.rolls).not.toBe(first.rolls);
});
