/** What a card shows. Selected wins over playable and over the shade, because the choice is never shaded. */
export function cardLook({
    isPlayable = false,
    isSelected = false,
    isShaded = false,
    isHeld = false,
}: {
    isPlayable?: boolean;
    isSelected?: boolean;
    isShaded?: boolean;
    /** Under the pointer, or with a visible focus. */
    isHeld?: boolean;
}) {
    return {
        isRaised: isSelected || (isPlayable && isHeld),
        isMarked: isSelected,
        hasPlayableLine: isPlayable && !isSelected,
        isShaded: isShaded && !isSelected,
        // Also when shaded or selected: a press changes the choice or lets it go.
        takesPress: isPlayable,
    };
}

/** Busy wins over disabled, so that the label stays readable while it waits. Only a resting button takes a press. */
export function buttonState({
    isDisabled = false,
    isBusy = false,
}: {
    isDisabled?: boolean;
    isBusy?: boolean;
}): 'resting' | 'busy' | 'disabled' {
    if (isBusy) {
        return 'busy';
    }

    return isDisabled ? 'disabled' : 'resting';
}

/** A note on at most two lines, broken where the longest line is shortest. The card grows to it, so it is never cut. */
export function noteLines(note: string): string[] {
    const words = note.split(' ');
    const breaks = words
        .slice(1)
        .map((_, index) => [
            words.slice(0, index + 1).join(' '),
            words.slice(index + 1).join(' '),
        ]);
    const longest = (lines: string[]) =>
        Math.max(...lines.map((line) => line.length));

    return breaks.reduce(
        (best, lines) => (longest(lines) < longest(best) ? lines : best),
        [note],
    );
}
