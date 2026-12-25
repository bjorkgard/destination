/** Sizes in pixels, and the largest turn in degrees. */
export type FanShape = {
    card: number;
    /** From one card to the next, at most and at least. */
    largestStep: number;
    /** Enough to say which card it is. Where not even this fits, the hand scrolls. */
    leastStep: number;
    largestTurn: number;
};

export const WIDE_FAN: FanShape = {
    card: 120,
    largestStep: 110,
    leastStep: 48,
    largestTurn: 9,
};

export const NARROW_FAN: FanShape = {
    card: 64,
    largestStep: 48,
    leastStep: 48,
    largestTurn: 4,
};

/** The turn from one card to the next while there are few, so that two cards do not stand far apart. */
const TURN_STEP = 2.25;

/** How each card of a hand lies on a wide circle: its turn, and how far it has dropped below the middle card. */
export function fan(
    count: number,
    width: number,
    { card, largestStep, leastStep, largestTurn }: FanShape,
): { step: number; cards: { turn: number; drop: number }[] } {
    const middle = (count - 1) / 2;
    const step =
        count < 2
            ? largestStep
            : Math.min(
                  largestStep,
                  Math.max(leastStep, (width - card) / (count - 1)),
              );
    const turnStep =
        middle === 0 ? 0 : Math.min(TURN_STEP, largestTurn / middle);
    const radius = turnStep === 0 ? 0 : step / Math.sin(radians(turnStep));

    return {
        step,
        cards: Array.from({ length: count }, (_, index) => {
            const turn = (index - middle) * turnStep;

            return { turn, drop: radius * (1 - Math.cos(radians(turn))) };
        }),
    };
}

function radians(degrees: number): number {
    return (degrees * Math.PI) / 180;
}
