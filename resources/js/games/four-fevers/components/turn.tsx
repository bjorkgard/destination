import type { ReactNode } from 'react';
import { PaperPanel } from '@/components/table/paper-panel';
import { TactileButton } from '@/components/table/tactile-button';
import { t } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { placeOf } from '../lib/choices';
import type { Picked } from '../lib/moment';
import type { Match, Rules } from '../types';
import { useArrowKeys } from './use-arrow-keys';

type Step = 'actions' | 'draw' | 'spread';

const BUTTON =
    'min-h-11 px-2 whitespace-nowrap four-fevers-tablet:min-[768px]:px-3 four-fevers-wide:px-3';

/** The three steps of a turn with the one now marked, and the buttons that belong to it. */
export function Turn({
    match,
    rules,
    picked,
    onPick,
    onDraw,
    isDrawing = false,
    onOpenSince,
}: {
    match: Match;
    rules: Rules;
    picked: Picked | null;
    onPick: (picked: Picked) => void;
    /** Carries out the draw. */
    onDraw: () => void;
    /** A move is being sent. */
    isDrawing?: boolean;
    /** Opens what has happened since the person's last move. */
    onOpenSince: () => void;
}) {
    const keys = useArrowKeys<HTMLElement>();
    const canAct = placeOf(match, 'pass') !== null;
    const canDraw =
        match.phase === 'draw' &&
        match.activeSeat === match.seat &&
        placeOf(match, 'go_on') !== null;
    const now = match.status === 'playing' ? stepNow(match) : null;
    const isQuiet = match.quietNights > 0;
    const actions = (
        <>
            {t('Actions')}
            <Rings match={match} rules={rules} />
        </>
    );

    return (
        <PaperPanel className="min-w-0 four-fevers-wide:px-3 four-fevers-wide:py-2">
            <section
                aria-label={t('The turn')}
                data-turn=""
                {...keys}
                className={cn(
                    '-my-px grid h-full items-center gap-x-1',
                    canAct
                        ? [
                              // "Actions" is a button, and stands first where all is in one row.
                              'grid-cols-[auto_1fr_1fr_auto] [grid-template-areas:"actions_draw_spread_end"]',
                              '@max-[21.25rem]/table:grid-cols-2 @max-[21.25rem]/table:gap-y-1 @max-[21.25rem]/table:[grid-template-areas:"draw_spread"_"actions_actions"_"end_end"]',
                              'four-fevers-side:grid-cols-2 four-fevers-side:grid-rows-[16px_44px] four-fevers-side:[grid-template-areas:"draw_spread"_"actions_end"]',
                              'four-fevers-wide:grid-cols-2 four-fevers-wide:[grid-template-areas:"draw_spread"_"actions_end"]',
                              'four-fevers-list:grid-cols-[1fr_auto] four-fevers-list:[grid-template-areas:"steps_steps"_"note_end"]',
                          ]
                        : [
                              'grid-cols-[auto_1fr_1fr_auto] [grid-template-areas:"actions_draw_spread_end"]',
                              '@max-[21.25rem]/table:grid-cols-2 @max-[21.25rem]/table:gap-y-1 @max-[21.25rem]/table:[grid-template-areas:"actions_actions"_"draw_spread"_"end_end"]',
                              'four-fevers-side:grid-cols-[auto_1fr_1fr] four-fevers-side:grid-rows-[16px_44px] four-fevers-side:[grid-template-areas:"actions_draw_spread"_"end_end_end"]',
                              'four-fevers-wide:grid-cols-[auto_1fr_1fr] four-fevers-wide:[grid-template-areas:"actions_draw_spread"_"end_end_end"]',
                          ],
                )}
            >
                <ol
                    className={cn(
                        'contents',
                        canAct &&
                            'four-fevers-list:flex four-fevers-list:justify-between four-fevers-list:[grid-area:steps]',
                    )}
                >
                    <li
                        aria-current={now === 'actions' ? 'step' : undefined}
                        className="[grid-area:actions]"
                    >
                        {canAct && (
                            <TactileButton
                                variant="white"
                                onClick={() => onPick({ kind: 'actions' })}
                                aria-pressed={picked?.kind === 'actions'}
                                className={cn(
                                    BUTTON,
                                    'w-full four-fevers-list:hidden',
                                )}
                            >
                                {actions}
                            </TactileButton>
                        )}
                        <button
                            type="button"
                            data-since=""
                            aria-label={`${t('Actions')}. ${t('Since your last move')}`}
                            onClick={onOpenSince}
                            className={cn(
                                // It takes 44 px for a finger out of the room above and below, and no place in the row.
                                'relative -my-3 inline-flex min-h-11 min-w-11 cursor-pointer items-center rounded-sheet outline-none focus-visible:focus-table',
                                canAct && 'hidden four-fevers-list:inline-flex',
                                // The button that draws lies under the steps there. The menu opens the same sheet.
                                canDraw && 'four-fevers-side:hidden',
                            )}
                        >
                            <StepText
                                isNow={now === 'actions'}
                                className="inline-flex items-center gap-2 ps-2 four-fevers-wide:ps-0"
                            >
                                {actions}
                            </StepText>
                        </button>
                        {canDraw && (
                            <StepText
                                isNow={false}
                                className="hidden items-center gap-2 ps-2 four-fevers-side:inline-flex"
                            >
                                {actions}
                            </StepText>
                        )}
                    </li>
                    <li
                        aria-current={now === 'draw' ? 'step' : undefined}
                        className="text-center [grid-area:draw]"
                    >
                        <StepText isNow={now === 'draw'}>
                            <Text
                                short={t('Draw :count', {
                                    count: rules.cardsPerDraw,
                                })}
                                long={t('Draw :count cards', {
                                    count: rules.cardsPerDraw,
                                })}
                            />
                        </StepText>
                    </li>
                    <li
                        aria-current={now === 'spread' ? 'step' : undefined}
                        className="text-center [grid-area:spread]"
                    >
                        <StepText isNow={now === 'spread'}>
                            {isQuiet ? (
                                t('No spread')
                            ) : (
                                <Text
                                    short={t('Spread :count', {
                                        count: match.infectionRate,
                                    })}
                                    long={t('Spread to :count cities', {
                                        count: match.infectionRate,
                                    })}
                                />
                            )}
                        </StepText>
                    </li>
                </ol>
                {canAct && (
                    <>
                        <p className="hidden text-small text-ink-soft [grid-area:note] four-fevers-wide:min-[1435px]:four-fevers-list:block">
                            {t('Stop early and go on to the draw')}
                        </p>
                        <TactileButton
                            variant="white"
                            onClick={() => onPick({ kind: 'stop' })}
                            aria-pressed={picked?.kind === 'stop'}
                            className={cn(BUTTON, '[grid-area:end]')}
                        >
                            {t('End actions')}
                        </TactileButton>
                    </>
                )}
                {canDraw && (
                    <TactileButton
                        onClick={onDraw}
                        isBusy={isDrawing}
                        className={cn(
                            BUTTON,
                            '[grid-area:end] four-fevers-wide:justify-self-end',
                        )}
                    >
                        {t('Draw :count cards', { count: rules.cardsPerDraw })}
                    </TactileButton>
                )}
            </section>
        </PaperPanel>
    );
}

function stepNow({ phase }: Match): Step {
    switch (phase) {
        case 'actions':
            return 'actions';
        case 'draw':
        case 'intensify':
        case 'second-epidemic':
            return 'draw';
        case 'spread':
        case 'infection-card':
            return 'spread';
    }
}

function StepText({
    isNow,
    className,
    children,
}: {
    isNow: boolean;
    className?: string;
    children: ReactNode;
}) {
    return (
        <span
            className={cn(
                'inline-block text-small/5 whitespace-nowrap four-fevers-side:text-small/3',
                isNow
                    ? 'border-b-3 border-link font-semibold'
                    : 'text-ink-soft',
                className,
            )}
        >
            {children}
        </span>
    );
}

/** The long words only where the column is wide. */
function Text({ short, long }: { short: string; long: string }) {
    return (
        <>
            <span className="four-fevers-wide:min-[1435px]:hidden">
                {short}
            </span>
            <span className="hidden four-fevers-wide:min-[1435px]:inline">
                {long}
            </span>
        </>
    );
}

/** One for each action, filled when it is taken. The status line has the number in words. */
function Rings({ match, rules }: { match: Match; rules: Rules }) {
    return (
        <span
            aria-hidden
            className="inline-flex gap-1 four-fevers-tablet:max-[767px]:hidden"
        >
            {Array.from({ length: rules.actions }, (_, index) => {
                const isTaken = index < rules.actions - match.actionsLeft;

                return (
                    <span
                        key={index}
                        data-ring={isTaken ? 'taken' : 'left'}
                        className={cn(
                            'size-2.5 rounded-full border-2 border-current',
                            isTaken &&
                                'bg-current forced-colors:bg-[CanvasText]',
                        )}
                    />
                );
            })}
        </span>
    );
}
