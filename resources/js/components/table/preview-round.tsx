import { useId, useReducer, useState } from 'react';
import { cn } from '@/lib/utils';
import { Die } from './die';
import type { DieValue } from './die-roll';
import { PaperPanel } from './paper-panel';
import { NAMES, YOU } from './preview-scene';
import { ScoreTrack } from './score-track';
import { TableSurface } from './table-surface';
import { TactileButton } from './tactile-button';

/** The last space of the track. The third roll takes you past it. */
const HIGHEST = 25;

/** The points of the others. Björn and Cecilia share a space, and your first roll takes you there too. */
const OTHERS = [
    { seat: 1, score: 17 },
    { seat: 2, score: 17 },
    { seat: 3, score: 9 },
    { seat: 4, score: 23 },
];

/** What the die shows, in this order and then again. In a game the server decides. */
export const ROLLS: readonly DieValue[] = [4, 4, 6, 1, 5];

export type Round = {
    /** The die has rolled so many times. */
    rolls: number;
    /** What it shows. */
    value: DieValue | null;
    /** The marker has not moved as far as the die shows. */
    isRolled: boolean;
    score: number;
};

export const START: Round = {
    rolls: 0,
    value: null,
    isRolled: false,
    score: 13,
};

/** What each step makes of the round. A step that is not allowed now changes nothing. */
export function playRound(round: Round, step: 'roll' | 'move'): Round {
    if ((step === 'roll') === round.isRolled) {
        return round;
    }

    return step === 'roll'
        ? {
              ...round,
              rolls: round.rolls + 1,
              value: ROLLS[round.rolls % ROLLS.length],
              isRolled: true,
          }
        : { ...round, isRolled: false, score: round.score + round.value! };
}

/**
 * A second small table, for the parts that have no room on the first: roll the die, move your marker, read the rules.
 * It has a lamp of its own, as another table. On the page of a game there is only one.
 */
export function PreviewRound() {
    const [{ rolls, value, isRolled, score }, play] = useReducer(
        playRound,
        START,
    );
    const [isOpen, setIsOpen] = useState(false);
    const rules = useId();

    return (
        <TableSurface
            lamp={{
                target: isOpen ? 'rules' : 'turn',
                pool: isOpen ? 'area' : 'object',
                isDown: false,
            }}
            className="pt-8 pb-10 sm:px-6"
        >
            <section
                aria-labelledby="round"
                className="mx-auto grid max-w-5xl grid-cols-1 gap-6"
            >
                <h2 id="round" className="px-3 text-title sm:px-0">
                    Count the points
                </h2>
                <TableSurface
                    material="felt"
                    className="grid grid-cols-1 gap-8 px-5 py-6 max-sm:rounded-none sm:p-8"
                >
                    <ScoreTrack
                        material="felt"
                        highest={HIGHEST}
                        players={[{ seat: YOU, score }, ...OTHERS].map(
                            (player) => ({
                                ...player,
                                name: NAMES[player.seat],
                            }),
                        )}
                    />
                    <div
                        data-lamp="turn"
                        className="mx-auto flex max-w-full flex-wrap items-center justify-center gap-x-6 gap-y-4"
                    >
                        <Die
                            value={value}
                            rollId={rolls}
                            isDisabled={isRolled}
                            onClick={() => play('roll')}
                        />
                        <p role="status" className="w-56 max-w-full text-body">
                            {isRolled ? (
                                <>
                                    {/* The eye waits until the die has landed. */}
                                    <span className="sr-only">
                                        You rolled {value}.{' '}
                                    </span>
                                    Move as many spaces as the die shows.
                                </>
                            ) : (
                                'Press the die to roll it.'
                            )}
                        </p>
                        <div className="flex flex-wrap justify-center gap-3">
                            <TactileButton
                                isDisabled={!isRolled}
                                onClick={() => play('move')}
                            >
                                Move your marker
                            </TactileButton>
                            <TactileButton
                                variant="white"
                                aria-expanded={isOpen}
                                aria-controls={rules}
                                onClick={() => setIsOpen(!isOpen)}
                            >
                                The rules
                            </TactileButton>
                        </div>
                    </div>
                </TableSurface>
                {/* The lamp finds this, as the sheet itself slides in. */}
                <div
                    data-lamp="rules"
                    className={cn(
                        'mx-6 max-w-md sm:mx-auto',
                        !isOpen && 'hidden',
                    )}
                >
                    <PaperPanel
                        id={rules}
                        isOpen={isOpen}
                        className="grid gap-2 p-5"
                    >
                        <h3 className="text-heading">The rules</h3>
                        <p className="text-body">
                            Your marker moves one space for each point. The
                            track ends at {HIGHEST}. A marker with more points
                            stays there, and the text under the track says how
                            many.
                        </p>
                    </PaperPanel>
                </div>
            </section>
        </TableSurface>
    );
}
