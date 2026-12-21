export type DieValue = 1 | 2 | 3 | 4 | 5 | 6;

export type Roll = {
    /** Null until the number is known. */
    value: DieValue | null;
    /** Another one for each roll, so that the same number twice is two rolls. */
    rollId: string | number;
};

/** Whether the die has something new to show. It never rolls towards a number it does not know. */
export function isNewRoll(shown: Roll, next: Roll): boolean {
    return (
        next.value !== null &&
        (next.value !== shown.value || next.rollId !== shown.rollId)
    );
}
