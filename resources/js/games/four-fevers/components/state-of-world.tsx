import type { ReactNode } from 'react';
import { t } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { piecesLeft } from '../lib/facts';
import { feverName } from '../lib/names';
import { FEVERS } from '../types';
import type { Fever, Match, Rules } from '../types';
import { FeverShape, feverColor } from './fever';
import { Shade } from './shade';
import { useArrowKeys } from './use-arrow-keys';

/** Which sheet a number opens. */
type WorldSheet = 'tracks' | 'fevers' | 'player-cards' | 'infection-cards';

type FeverState = 'spreading' | 'cured' | 'eradicated';

/** All of them can be pressed, for a sheet that says what the number means. */
const NUMBER =
    'relative cursor-pointer outline-none hover:bg-white/10 focus-visible:z-1 focus-visible:rounded-piece focus-visible:focus-table-inset';

/** The panels give 44 px to a finger where they are lower, into the gaps above and below. */
const TARGET =
    '-my-1.5 min-h-11 @max-[22.375rem]/table:-my-0 four-fevers-side:-my-0 four-fevers-tablet:my-0 four-fevers-tablet:min-h-12 four-fevers-wide:my-0';

/**
 * Outbreaks and rate, the four fevers and the four piles. One row on phones and tablets, and three panels in wide
 * windows. From 1435 px wide the two tracks lie on the edges of the board, and the group is no box of its own.
 */
export function StateOfWorld({
    match,
    rules,
    isShaded,
    onOpen,
}: {
    match: Match;
    rules: Rules;
    isShaded: boolean;
    onOpen: (sheet: WorldSheet) => void;
}) {
    const keys = useArrowKeys<HTMLElement>();
    const { outbreaks, infectionRate: rate } = match;
    const outbreakName = t('Outbreaks: :count of :total', {
        count: outbreaks,
        total: rules.outbreaks,
    });
    const rateName = t('Infection rate: :count', { count: rate });

    const outbreaksText = `${outbreaks}/${rules.outbreaks}`;
    const number = (text: string, isBesideWord: boolean) => (
        <b
            className={cn(
                'text-small/4',
                isBesideWord
                    ? 'hidden four-fevers-tablet:inline four-fevers-wide:inline'
                    : 'four-fevers-tablet:hidden four-fevers-wide:hidden',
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
                'before:absolute before:inset-0 before:-z-1 before:rounded-piece before:bg-felt before:shadow-rest forced-colors:before:border four-fevers-wide:before:hidden',
                // Under 358 px, as on a phone on its side, seven of them do not fit in a row.
                '@max-[22.375rem]/table:-my-2 @max-[22.375rem]/table:auto-rows-[2.75rem] @max-[22.375rem]/table:grid-cols-12 @max-[22.375rem]/table:before:inset-y-2',
                '@max-[21.25rem]/table:-mx-[3px] @max-[21.25rem]/table:-my-2 @max-[21.25rem]/table:auto-rows-[2.75rem] @max-[21.25rem]/table:grid-cols-4 @max-[21.25rem]/table:before:inset-x-[3px] @max-[21.25rem]/table:before:inset-y-2',
                'four-fevers-side:-my-2 four-fevers-side:auto-rows-[2.75rem] four-fevers-side:grid-cols-12 four-fevers-side:before:inset-y-2',
                'four-fevers-wide:grid-cols-1 four-fevers-wide:grid-rows-[36px_minmax(52px,auto)_minmax(58px,auto)] four-fevers-wide:gap-2.5',
                'four-fevers-wide:min-[1435px]:contents',
            )}
        >
            <button
                type="button"
                data-part="tracks"
                aria-label={`${outbreakName}. ${rateName}`}
                onClick={() => onOpen('tracks')}
                className={cn(
                    NUMBER,
                    TARGET,
                    'grid content-center px-1 text-start text-count/4 whitespace-nowrap @max-[23.375rem]/table:px-0.5 @max-[22.375rem]/table:col-span-5 @max-[22.375rem]/table:pt-2 @max-[21.25rem]/table:col-span-2 @max-[21.25rem]/table:text-small/4 @min-[24rem]/table:text-small/4 four-fevers-side:col-span-5 four-fevers-side:pt-2 four-fevers-tablet:px-3 four-fevers-wide:-my-1 four-fevers-wide:flex four-fevers-wide:items-center four-fevers-wide:justify-between four-fevers-wide:px-3 four-fevers-wide:text-small four-fevers-wide:before:absolute four-fevers-wide:before:inset-x-0 four-fevers-wide:before:inset-y-1 four-fevers-wide:before:-z-1 four-fevers-wide:before:rounded-piece four-fevers-wide:before:bg-felt four-fevers-wide:before:shadow-rest four-fevers-wide:min-[1435px]:hidden',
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
                    className="hidden four-fevers-wide:inset-y-1 four-fevers-wide:block"
                />
            </button>
            <Track
                side="left"
                name={outbreakName}
                title={t('Outbreaks')}
                now={outbreaks}
                isShaded={isShaded}
                places={Array.from({ length: rules.outbreaks + 1 }, (_, step) =>
                    step === rules.outbreaks ? `${step} !` : `${step}`,
                )}
                onOpen={() => onOpen('tracks')}
            />
            <Track
                side="right"
                name={rateName}
                title={t('Infection rate')}
                now={match.infectionStep - 1}
                isShaded={isShaded}
                places={rules.infectionRates.map(String)}
                onOpen={() => onOpen('tracks')}
            />
            <div
                data-part="fevers"
                className="relative contents four-fevers-wide:grid four-fevers-wide:grid-cols-4 four-fevers-wide:rounded-piece four-fevers-wide:bg-felt four-fevers-wide:shadow-rest four-fevers-wide:min-[1435px]:[grid-area:fevers] four-fevers-wide:forced-colors:border"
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
                    className="hidden four-fevers-wide:block"
                />
            </div>
            <div
                data-part="decks"
                className="contents four-fevers-wide:grid four-fevers-wide:grid-cols-2 four-fevers-wide:gap-2 four-fevers-wide:min-[1435px]:[grid-area:decks]"
            >
                <Deck
                    name={t('Player cards: :left left, :used used', {
                        left: match.playerDeckCount,
                        used: match.playerDiscard.length,
                    })}
                    title={t('Player cards')}
                    shortTitle={t('Cards')}
                    left={match.playerDeckCount}
                    used={match.playerDiscard.length}
                    lamp="player-cards"
                    className="four-fevers-wide:bg-(--color-deck-player)"
                    isShaded={isShaded}
                    onOpen={() => onOpen('player-cards')}
                />
                <Deck
                    name={t('Infection cards: :left left, :used used', {
                        left: match.infectionDeckCount,
                        used: match.infectionDiscard.length,
                    })}
                    title={t('Infection')}
                    shortTitle={t('Infect')}
                    left={match.infectionDeckCount}
                    used={match.infectionDiscard.length}
                    className="four-fevers-wide:bg-(--color-deck-infection)"
                    isShaded={isShaded}
                    onOpen={() => onOpen('infection-cards')}
                />
            </div>
            <Shade
                isShaded={isShaded}
                className="z-1 @max-[22.375rem]/table:inset-y-2 four-fevers-side:inset-y-2 four-fevers-wide:hidden"
            />
        </section>
    );
}

/** A track on the edge of the board. The other layouts have its number instead. */
function Track({
    side,
    name,
    title,
    now,
    places,
    isShaded,
    onOpen,
}: {
    side: 'left' | 'right';
    name: string;
    title: string;
    /** The place now, from 0. */
    now: number;
    places: string[];
    isShaded: boolean;
    onOpen: () => void;
}) {
    return (
        <button
            type="button"
            data-part={`track-${side}`}
            aria-label={name}
            onClick={onOpen}
            className={cn(
                NUMBER,
                // It lies on the board, which keeps its colours.
                'z-1 hidden w-15 flex-col gap-1.5 px-1.5 pt-2 pb-4 text-start forced-color-adjust-none [grid-area:board] four-fevers-wide:min-[1435px]:flex',
                side === 'right' && 'justify-self-end text-end',
            )}
        >
            {/* "Outbreaks" needs 61 px at 14 px, and the edge has 60. */}
            <span
                className={
                    side === 'left'
                        ? 'text-count/3.5'
                        : '-ms-2 text-small/3.5 font-semibold'
                }
            >
                {title}
            </span>
            <ol
                aria-hidden
                className="flex min-h-0 w-full flex-1 flex-col border-x border-t border-board-line text-center text-small font-semibold"
                style={{ maxHeight: places.length * 63 }}
            >
                {places.map((place, index) => (
                    <li
                        key={index}
                        data-now={index === now ? '' : undefined}
                        className={cn(
                            'grid min-h-0 flex-1 place-items-center border-b border-board-line',
                            index === now && 'bg-white text-key',
                        )}
                    >
                        {place}
                    </li>
                ))}
            </ol>
            <Shade isShaded={isShaded} />
        </button>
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
    const total = rules.piecesPerFever;
    const left = piecesLeft(fever, match, rules);
    const state: FeverState = !match.cured.includes(fever)
        ? 'spreading'
        : left === total
          ? 'eradicated'
          : 'cured';
    const isFew = state !== 'eradicated' && left === 1;

    return (
        <button
            type="button"
            aria-label={feverLabel(feverName(fever), state, left, total)}
            onClick={onOpen}
            className={cn(
                NUMBER,
                TARGET,
                'order-1 grid content-center justify-items-center @max-[22.375rem]/table:col-span-3 @max-[22.375rem]/table:pb-2 @max-[21.25rem]/table:order-2 @max-[21.25rem]/table:col-span-1 four-fevers-side:col-span-3 four-fevers-side:pb-2 four-fevers-wide:order-none',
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
                <span className="flex items-center gap-1 text-label/4 font-semibold four-fevers-tablet:text-[1.0625rem]/5 four-fevers-tablet:font-bold four-fevers-wide:text-[1.0625rem]/5 four-fevers-wide:font-bold">
                    <FeverShape
                        fever={fever}
                        className="size-3 forced-colors:text-[CanvasText]! four-fevers-tablet:size-4 four-fevers-wide:size-4"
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
    const long = 'hidden four-fevers-tablet:inline four-fevers-wide:inline';
    const short = 'four-fevers-tablet:hidden four-fevers-wide:hidden';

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

function feverLabel(
    fever: string,
    state: FeverState,
    count: number,
    total: number,
): string {
    switch (state) {
        case 'spreading':
            return t(':fever: :count left of :total, not cured', {
                fever,
                count,
                total,
            });
        case 'cured':
            return t(':fever: :count left of :total, cured', {
                fever,
                count,
                total,
            });
        case 'eradicated':
            return t(':fever: eradicated', { fever });
    }
}

/** A deck and its used cards, which open the same sheet. */
function Deck({
    name,
    title,
    shortTitle,
    left,
    used,
    lamp,
    className,
    isShaded,
    onOpen,
}: {
    name: string;
    title: string;
    shortTitle: string;
    left: number;
    used: number;
    lamp?: string;
    /** The colour of its back. */
    className: string;
    isShaded: boolean;
    onOpen: () => void;
}) {
    const pile =
        'four-fevers-wide:flex four-fevers-wide:min-w-0 four-fevers-wide:flex-col four-fevers-wide:justify-between four-fevers-wide:rounded-piece four-fevers-wide:px-1.5 four-fevers-wide:py-1 four-fevers-wide:shadow-rest four-fevers-wide:forced-colors:border';
    const number =
        'text-small/4 font-bold four-fevers-wide:text-[1.125rem]/5 four-fevers-wide:min-[1435px]:text-[1.25rem]/6';

    return (
        <button
            type="button"
            data-lamp={lamp}
            aria-label={name}
            onClick={onOpen}
            className={cn(
                NUMBER,
                TARGET,
                'grid content-center px-1 text-start text-count/4 whitespace-nowrap @max-[23.375rem]/table:px-0.5 @max-[22.375rem]/table:pt-2 @max-[21.25rem]/table:order-1 @max-[21.25rem]/table:col-span-2 @max-[21.25rem]/table:text-small/4 @min-[24rem]/table:text-small/4 four-fevers-side:pt-2 four-fevers-tablet:px-3 four-fevers-wide:grid-cols-2 four-fevers-wide:content-stretch four-fevers-wide:gap-2 four-fevers-wide:p-0',
                lamp === undefined
                    ? '@max-[22.375rem]/table:col-span-4 @max-[21.25rem]/table:col-span-4 @max-[21.25rem]/table:pt-0 four-fevers-side:col-span-4'
                    : '@max-[22.375rem]/table:col-span-3 four-fevers-side:col-span-3',
            )}
        >
            <PileText
                className={cn(pile, className)}
                title={
                    <>
                        <span className="four-fevers-wide:min-[1435px]:hidden">
                            {shortTitle}
                        </span>
                        <span className="hidden four-fevers-wide:min-[1435px]:inline">
                            {title}
                        </span>
                    </>
                }
                numberClass={number}
                count={left}
                unit={t('left')}
            />
            <PileText
                className={cn(
                    pile,
                    'four-fevers-wide:bg-card-stock four-fevers-wide:text-key',
                )}
                title={t('Used')}
                numberClass={number}
                count={used}
            />
            <Shade
                isShaded={isShaded}
                className="hidden four-fevers-wide:block"
            />
        </button>
    );
}

function PileText({
    title,
    count,
    unit,
    numberClass,
    className,
}: {
    title: ReactNode;
    count: number;
    unit?: string;
    numberClass: string;
    className: string;
}) {
    return (
        <span className={className}>
            <span>{title}</span>{' '}
            <span>
                <span className={numberClass}>{count}</span>
                {unit && (
                    <span className="hidden four-fevers-wide:min-[1435px]:inline">
                        {' '}
                        {unit}
                    </span>
                )}
            </span>
        </span>
    );
}
