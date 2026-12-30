import { t } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { feverStatus, worldNames } from '../lib/world';
import type { FeverState, WorldSheet } from '../lib/world';
import { FEVERS } from '../types';
import type { Fever, Match, Rules } from '../types';
import { FeverShape, feverColor } from './fever';
import { Shade } from './shade';
import { useArrowKeys } from './use-arrow-keys';

/** All of them can be pressed, for a sheet that says what the number means. */
const NUMBER =
    'relative cursor-pointer outline-none hover:bg-white/10 focus-visible:z-1 focus-visible:rounded-piece focus-visible:focus-table-inset';

/** The panels give 44 px to a finger where they are lower, into the gaps above and below. */
const TARGET =
    '-my-1.5 min-h-11 @max-[22.375rem]/table:-my-0 four-fevers-side:-my-0 four-fevers-tablet:my-0 four-fevers-tablet:min-h-12 four-fevers-panels:my-0';

/**
 * Outbreaks and rate, the four fevers and the four piles. One row on phones and tablets, and three panels beside a board
 * that is too small for them. Where they lie on the board, the row is there only in the close view, over its top edge.
 */
export function StateOfWorld({
    match,
    rules,
    isShaded,
    isOnBoard = false,
    isWhole = true,
    onOpen,
}: {
    match: Match;
    rules: Rules;
    isShaded: boolean;
    /** The places on the board have the sheets now. The style sheet knows it too, and hides the row before anything is measured. */
    isOnBoard?: boolean;
    /** The whole map shows. */
    isWhole?: boolean;
    onOpen: (sheet: WorldSheet) => void;
}) {
    const keys = useArrowKeys<HTMLElement>();
    const { outbreaks, infectionRate: rate } = match;
    const names = worldNames(match, rules);
    const outbreaksText = `${outbreaks}/${rules.outbreaks}`;
    const number = (text: string, isBesideWord: boolean) => (
        <b
            className={cn(
                'text-small/4',
                isBesideWord
                    ? 'hidden four-fevers-tablet:inline four-fevers-panels:inline'
                    : 'four-fevers-tablet:hidden four-fevers-panels:hidden',
            )}
        >
            {text}
        </b>
    );

    return (
        <section
            aria-label={t('The state of the world')}
            {...keys}
            className={cn(
                'relative isolate grid min-w-0 grid-cols-[auto_auto_auto_repeat(4,minmax(44px,1fr))] rounded-piece text-on-felt [grid-area:world]',
                // The panel itself, since the buttons need more height than it has where they lie in rows.
                'before:absolute before:inset-0 before:-z-1 before:rounded-piece before:bg-felt before:shadow-rest forced-colors:before:border four-fevers-panels:before:hidden',
                // Under 358 px, as on a phone on its side, seven of them do not fit in a row.
                '@max-[22.375rem]/table:-my-2 @max-[22.375rem]/table:auto-rows-[2.75rem] @max-[22.375rem]/table:grid-cols-12 @max-[22.375rem]/table:before:inset-y-2',
                '@max-[21.25rem]/table:-mx-[3px] @max-[21.25rem]/table:-my-2 @max-[21.25rem]/table:auto-rows-[2.75rem] @max-[21.25rem]/table:grid-cols-4 @max-[21.25rem]/table:before:inset-x-[3px] @max-[21.25rem]/table:before:inset-y-2',
                'four-fevers-side:-my-2 four-fevers-side:auto-rows-[2.75rem] four-fevers-side:grid-cols-12 four-fevers-side:before:inset-y-2',
                'four-fevers-panels:grid-cols-1 four-fevers-panels:grid-rows-[36px_minmax(52px,auto)_minmax(58px,auto)] four-fevers-panels:gap-2.5',
                // 8 px from the board to what a finger can press. The map in world-map.tsx has as much room over it.
                isWhole
                    ? 'four-fevers-board:hidden'
                    : 'four-fevers-board:z-1 four-fevers-board:mx-2 four-fevers-board:mt-3.5 four-fevers-board:h-8 four-fevers-board:max-w-160 four-fevers-board:self-start four-fevers-board:[grid-area:board]',
            )}
        >
            <button
                type="button"
                data-part="tracks"
                aria-label={`${names.outbreaks}. ${names.rate}`}
                onClick={() => onOpen('tracks')}
                className={cn(
                    NUMBER,
                    TARGET,
                    'grid content-center px-1 text-start text-count/4 whitespace-nowrap @max-[23.375rem]/table:px-0.5 @max-[22.375rem]/table:col-span-5 @max-[22.375rem]/table:pt-2 @max-[21.25rem]/table:col-span-2 @max-[21.25rem]/table:text-small/4 @min-[24rem]/table:text-small/4 four-fevers-side:col-span-5 four-fevers-side:pt-2 four-fevers-tablet:px-3 four-fevers-panels:-my-1 four-fevers-panels:flex four-fevers-panels:items-center four-fevers-panels:justify-between four-fevers-panels:px-3 four-fevers-panels:text-small four-fevers-panels:before:absolute four-fevers-panels:before:inset-x-0 four-fevers-panels:before:inset-y-1 four-fevers-panels:before:-z-1 four-fevers-panels:before:rounded-piece four-fevers-panels:before:bg-felt four-fevers-panels:before:shadow-rest',
                )}
            >
                {/* On a phone both numbers stand under the word, since the fevers need 44 px each. */}
                <span>
                    {t('Outbreaks')} {number(outbreaksText, true)}
                </span>
                <span>
                    {number(outbreaksText, false)} {t('Rate')}{' '}
                    <b className="text-small/4">{rate}</b>
                </span>
                <Shade
                    isShaded={isShaded}
                    className="hidden four-fevers-panels:inset-y-1 four-fevers-panels:block"
                />
            </button>
            <div
                data-part="fevers"
                className="relative contents four-fevers-panels:grid four-fevers-panels:grid-cols-4 four-fevers-panels:rounded-piece four-fevers-panels:bg-felt four-fevers-panels:shadow-rest four-fevers-panels:forced-colors:border"
            >
                {FEVERS.map((fever) => (
                    <FeverNumber
                        key={fever}
                        fever={fever}
                        match={match}
                        rules={rules}
                        onOpen={() => onOpen('fevers')}
                    />
                ))}
                <Shade
                    isShaded={isShaded}
                    className="hidden four-fevers-panels:block"
                />
            </div>
            <div
                data-part="decks"
                className="contents four-fevers-panels:grid four-fevers-panels:grid-cols-2 four-fevers-panels:gap-2"
            >
                <Deck
                    name={names.playerCards}
                    title={t('Cards')}
                    left={match.playerDeckCount}
                    used={match.playerDiscard.length}
                    lamp={isOnBoard ? undefined : 'player-cards'}
                    className="four-fevers-panels:bg-(--color-deck-player)"
                    isShaded={isShaded}
                    onOpen={() => onOpen('player-cards')}
                />
                <Deck
                    name={names.infectionCards}
                    title={t('Infect')}
                    left={match.infectionDeckCount}
                    used={match.infectionDiscard.length}
                    className="four-fevers-panels:bg-(--color-deck-infection)"
                    isShaded={isShaded}
                    onOpen={() => onOpen('infection-cards')}
                />
            </div>
            <Shade
                isShaded={isShaded}
                className="z-1 @max-[22.375rem]/table:inset-y-2 four-fevers-side:inset-y-2 four-fevers-panels:hidden"
            />
        </section>
    );
}

function FeverNumber({
    fever,
    match,
    rules,
    onOpen,
}: {
    fever: Fever;
    match: Match;
    rules: Rules;
    onOpen: () => void;
}) {
    const { state, left, total, isFew, name } = feverStatus(
        fever,
        match,
        rules,
    );

    return (
        <button
            type="button"
            aria-label={name}
            onClick={onOpen}
            className={cn(
                NUMBER,
                TARGET,
                'order-1 grid content-center justify-items-center @max-[22.375rem]/table:col-span-3 @max-[22.375rem]/table:pb-2 @max-[21.25rem]/table:order-2 @max-[21.25rem]/table:col-span-1 four-fevers-side:col-span-3 four-fevers-side:pb-2 four-fevers-panels:order-none',
                state === 'eradicated' && 'text-on-felt-soft',
            )}
        >
            <span
                data-few={isFew ? '' : undefined}
                className={cn(
                    'grid justify-items-center rounded-[2px] px-0.5',
                    isFew && 'outline-[1.5px] -outline-offset-1 outline-white',
                )}
            >
                <span className="flex items-center gap-1 text-label/4 font-semibold four-fevers-tablet:text-[1.0625rem]/5 four-fevers-tablet:font-bold four-fevers-panels:text-[1.0625rem]/5 four-fevers-panels:font-bold">
                    <FeverShape
                        fever={fever}
                        className="size-3 forced-colors:text-[CanvasText]! four-fevers-tablet:size-4 four-fevers-panels:size-4"
                        style={
                            state === 'eradicated'
                                ? undefined
                                : { color: feverColor(fever) }
                        }
                    />
                    {state === 'eradicated' ? '✕' : left}
                </span>
                <FeverText state={state} left={left} total={total} />
            </span>
        </button>
    );
}

/** Under the number. Short on a phone, and longer where there is room. */
function FeverText({
    state,
    left,
    total,
}: {
    state: FeverState;
    left: number;
    total: number;
}) {
    const long = 'hidden four-fevers-tablet:inline four-fevers-panels:inline';
    const short = 'four-fevers-tablet:hidden four-fevers-panels:hidden';

    return (
        <span className="text-count/4 whitespace-nowrap @max-[21.25rem]/table:text-small/4 @min-[24rem]/table:text-small/4">
            {state === 'cured' ? (
                <>
                    <span className={long}>✓ </span>
                    {t('Cured')}
                </>
            ) : state === 'eradicated' ? (
                <>
                    <span className={long}>{t('Eradicated')}</span>
                    <span className={short}>{t('gone')}</span>
                </>
            ) : left === 0 ? (
                t('none')
            ) : (
                <>
                    <span className={long}>
                        {t('left of :total', { total })}
                    </span>
                    <span className={short}>{t('of :total', { total })}</span>
                </>
            )}
        </span>
    );
}

/** A deck and its used cards, which open the same sheet. */
function Deck({
    name,
    title,
    left,
    used,
    lamp,
    className,
    isShaded,
    onOpen,
}: {
    name: string;
    title: string;
    left: number;
    used: number;
    lamp?: string;
    /** The colour of its back. */
    className: string;
    isShaded: boolean;
    onOpen: () => void;
}) {
    const pile =
        'four-fevers-panels:flex four-fevers-panels:min-w-0 four-fevers-panels:flex-col four-fevers-panels:justify-between four-fevers-panels:rounded-piece four-fevers-panels:px-1.5 four-fevers-panels:py-1 four-fevers-panels:shadow-rest four-fevers-panels:forced-colors:border';
    const number =
        'text-small/4 font-bold four-fevers-panels:text-[1.125rem]/5';

    return (
        <button
            type="button"
            data-lamp={lamp}
            aria-label={name}
            onClick={onOpen}
            className={cn(
                NUMBER,
                TARGET,
                'grid content-center px-1 text-start text-count/4 whitespace-nowrap @max-[23.375rem]/table:px-0.5 @max-[22.375rem]/table:pt-2 @max-[21.25rem]/table:order-1 @max-[21.25rem]/table:col-span-2 @max-[21.25rem]/table:text-small/4 @min-[24rem]/table:text-small/4 four-fevers-side:pt-2 four-fevers-tablet:px-3 four-fevers-panels:grid-cols-2 four-fevers-panels:content-stretch four-fevers-panels:gap-2 four-fevers-panels:p-0',
                lamp === undefined
                    ? '@max-[22.375rem]/table:col-span-4 @max-[21.25rem]/table:col-span-4 @max-[21.25rem]/table:pt-0 four-fevers-side:col-span-4'
                    : '@max-[22.375rem]/table:col-span-3 four-fevers-side:col-span-3',
            )}
        >
            <PileText
                className={cn(pile, className)}
                title={title}
                numberClass={number}
                count={left}
            />
            <PileText
                className={cn(
                    pile,
                    'four-fevers-panels:bg-card-stock four-fevers-panels:text-key',
                )}
                title={t('Used')}
                numberClass={number}
                count={used}
            />
            <Shade
                isShaded={isShaded}
                className="hidden four-fevers-panels:block"
            />
        </button>
    );
}

function PileText({
    title,
    count,
    numberClass,
    className,
}: {
    title: string;
    count: number;
    numberClass: string;
    className: string;
}) {
    return (
        <span className={className}>
            <span>{title}</span> <span className={numberClass}>{count}</span>
        </span>
    );
}
