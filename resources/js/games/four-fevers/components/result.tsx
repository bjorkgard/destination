import { TactileButton } from '@/components/table/tactile-button';
import { t } from '@/lib/i18n';
import { create } from '@/routes/four-fevers/play';
import { create as createRoom } from '@/routes/four-fevers/rooms';
import { lossOf, tell } from '../lib/events';
import { isRoom } from '../lib/room-match';
import type { MatchEvent, Table } from '../types';

/** The page moves the focus here when the person's own move ends the match. */
export const RESULT_TITLE_ID = 'result-title';

/** How it went, on the middle of the board. The team wins or loses together, so nobody is placed. */
export function Result({
    table,
    events,
    onSeeBoard,
}: {
    table: Table;
    events: MatchEvent[];
    onSeeBoard: () => void;
}) {
    const { match, rules } = table;
    const isWon = match.loss === null;
    const loss = lossOf(events, table);
    const line = isWon
        ? tell(
              events.filter(({ type }) => type === 'match_won'),
              table,
          ).at(0)?.text
        : loss && `${loss.title}. ${loss.reason}`;

    return (
        <section
            data-lamp="result"
            data-part="result"
            aria-labelledby={RESULT_TITLE_ID}
            className="grid w-full gap-2 rounded-sheet border border-transparent bg-sheet p-3 text-center text-ink shadow-above [--focus-gap:var(--color-sheet)] dark:border-line four-fevers-side:gap-1.5 four-fevers-tablet-low:gap-3 four-fevers-tablet-low:p-5 four-fevers-tablet:gap-3 four-fevers-tablet:p-5 four-fevers-wide:gap-3 four-fevers-wide:p-5"
        >
            <h2
                id={RESULT_TITLE_ID}
                tabIndex={-1}
                className={
                    isWon
                        ? 'mx-auto rounded-sheet border-b-3 border-brass px-2 text-heading outline-none focus-visible:focus-table'
                        : 'rounded-sheet text-heading outline-none focus-visible:focus-table'
                }
            >
                {isWon ? t('The team won') : t('The team lost')}
            </h2>
            {line && <p className="text-small/4.5">{line}</p>}
            {isWon && match.seats[match.seat].heldByBot && (
                <p className="text-small/4.5">
                    {t(
                        'A bot had your seat at the end, so the match does not count as a win for you.',
                    )}
                </p>
            )}
            {/* The longest name gets its room first, so that each name has one line. */}
            <dl className="grid grid-cols-[1fr_1fr_1fr_auto] gap-2 @max-[21.25rem]/table:grid-cols-2">
                <Fact
                    name={t('Cures')}
                    value={`${match.cured.length}/${rules.cures}`}
                />
                <Fact name={t('Turns')} value={String(match.turns)} />
                <Fact
                    name={t('Outbreaks')}
                    value={`${match.outbreaks}/${rules.outbreaks}`}
                />
                <Fact
                    name={t('Player cards left')}
                    value={String(match.playerDeckCount)}
                />
            </dl>
            <div className="grid grid-cols-2 gap-2 @max-[21.25rem]/table:grid-cols-1">
                <TactileButton
                    variant="white"
                    onClick={onSeeBoard}
                    className="min-h-11 px-2 py-1.5"
                >
                    {t('See the board')}
                </TactileButton>
                <TactileButton
                    href={isRoom(match) ? createRoom() : create()}
                    className="min-h-11 px-2 py-1.5"
                >
                    {t('Play again')}
                </TactileButton>
            </div>
        </section>
    );
}

function Fact({ name, value }: { name: string; value: string }) {
    return (
        <div className="flex flex-col-reverse justify-end">
            <dt className="text-small/4 text-ink-soft">{name}</dt>
            <dd className="text-label font-semibold">{value}</dd>
        </div>
    );
}
