import { router, usePage } from '@inertiajs/react';
import { Info, X } from 'lucide-react';
import { PaperPanel } from '@/components/table/paper-panel';
import { TactileButton } from '@/components/table/tactile-button';
import { GUIDE_STEPS, returnPath } from '@/lib/guide';
import type { Coach } from '@/lib/guide';
import { create } from '@/routes/destination-goteborg/play';
import { t } from '@/lib/i18n';

/** Gets the focus on each new step, so that it is read out. */
export const COACH_TEXT_ID = 'coach-text';

function stepText(step: number): string {
    switch (step) {
        case 1:
            return t(
                'Welcome! You play a short game against Anna and Erik. Claim routes to join the two stations on each of your trips. Nothing is saved.',
            );
        case 2:
            return t(
                'Choose your trips. Keep A and B: they are short and share a route. Leave C: long trips give many points, but a missed trip takes them away.',
            );
        case 3:
            return t(
                'Your turn. You can draw cards, claim a route or draw trips. Draw two cards: take Line 5 from the face-up row. Your trips need Line 5.',
            );
        case 4:
            return t(
                'Now draw one more card. Draw from the deck: it is hidden and can be anything.',
            );
        case 5:
            return t(
                'Claim a route. Open Routes and choose Hjalmar Brantingsplatsen – Brunnsparken, the Line 5 one. You pay with 3 Line 5 cards.',
            );
        case 6:
            return t(
                'A taxi can stand in for any card. Claim Järntorget – Brunnsparken, the Line 1 one. You pay with your Line 1 card and your taxi.',
            );
        case 7:
            return t(
                'Trip A is complete. Its 4 points are added at the end. Trip B is not complete yet, so it would take 5 points away.',
            );
        case 8:
            return t(
                'The game ends when someone has 2 cars or fewer left. Then everyone gets one last turn. The longest connected route gives 10 extra points.',
            );
        default:
            return t('That is all you need. Most points wins.');
    }
}

/** What the guide says now. */
export function coachText(coach: Coach, isBotsPlaying: boolean): string {
    return isBotsPlaying ? botText(coach.step) : stepText(coach.step);
}

/** While the bots play the turns before the step. */
function botText(step: number): string {
    return step === 6
        ? t(
              'The Line 3 route beside yours is now closed. With three players or fewer, only one of two parallel routes can be claimed.',
          )
        : t('Anna and Erik are taking their turns.');
}

/** What to do instead, for the steps that wait for a move. */
export function stepHint(step: number): string | null {
    switch (step) {
        case 2:
            return t('Tick A and B, then keep them.');
        case 3:
            return t(
                'Take Line 5 this time. A face-up taxi would use your whole turn.',
            );
        case 4:
            return t('Draw from the deck this time.');
        case 5:
            return t(
                'Claim Hjalmar Brantingsplatsen – Brunnsparken with Line 5.',
            );
        case 6:
            return t(
                'Claim Järntorget – Brunnsparken with Line 1 and the taxi.',
            );
        default:
            return null;
    }
}

/** The guide's sheet between the seats and the board, or under the seats in the right column, where its text scrolls. Beside the board its buttons lie beside the step, to leave height for the board. */
export function CoachCard({
    coach,
    isBotsPlaying,
    isWaitingForMove,
    onReadOn,
    onRestart,
}: {
    coach: Coach;
    isBotsPlaying: boolean;
    /** Whether the step is played with a move, not with a button here. */
    isWaitingForMove: boolean;
    onReadOn: () => void;
    onRestart: () => void;
}) {
    const { url } = usePage();
    const hint = coach.hasHint ? stepHint(coach.step) : null;
    const isAtEnd = coach.step === GUIDE_STEPS;

    return (
        <PaperPanel
            role="region"
            aria-label={t('How to play')}
            className="grid shrink-0 grid-cols-[1fr_auto_auto] items-center gap-x-2 gap-y-1 px-3 py-1 table-tablet:px-4 table-tablet:py-3 table-wide:px-4 table-wide:py-2 table-board:min-h-0 table-board:grid-rows-[auto_minmax(0,1fr)]"
        >
            <p className="text-small text-ink-soft">
                {t('Step :n of :total', {
                    n: coach.step,
                    total: GUIDE_STEPS,
                })}
            </p>
            <div className="col-span-full row-start-2 flex flex-col gap-1 pb-1 table-board:max-h-full table-board:self-start table-board:overflow-y-auto">
                <p
                    // A new element for each text, so that the focus reads it out.
                    key={`${coach.step}-${isBotsPlaying}`}
                    id={COACH_TEXT_ID}
                    tabIndex={-1}
                    className="rounded-sheet text-body outline-none focus-visible:focus-table"
                >
                    {coachText(coach, isBotsPlaying)}
                </p>
                <div role="status">
                    {hint !== null && (
                        <p className="flex items-start gap-2 text-label">
                            <Info
                                className="mt-0.5 size-4 shrink-0"
                                aria-hidden
                            />
                            {hint}
                        </p>
                    )}
                </div>
            </div>
            {isAtEnd && (
                <div className="col-span-full row-start-3 flex flex-wrap gap-2 pb-1 table-tablet-low:col-[2] table-tablet-low:row-start-1 table-tablet-low:pb-0 table-tablet:col-[2] table-tablet:row-start-1 table-tablet:pb-0 table-wide:col-[2] table-wide:row-start-1 table-wide:pb-0 table-board:col-span-full table-board:row-start-3 table-board:pb-1">
                    <TactileButton
                        href={create()}
                        replace
                        className="min-h-11 px-4 py-1.5"
                    >
                        {t('Start a real game')}
                    </TactileButton>
                    <TactileButton
                        variant="white"
                        onClick={onRestart}
                        className="min-h-11 px-4 py-1.5"
                    >
                        {t('Play again')}
                    </TactileButton>
                </div>
            )}
            {/* After the text for the keyboard, as they answer it. */}
            <div className="col-start-3 row-start-1 flex flex-wrap items-center justify-end gap-2">
                {!isBotsPlaying && !isWaitingForMove && !isAtEnd && (
                    <TactileButton
                        onClick={onReadOn}
                        className="min-h-11 px-4 py-1.5"
                    >
                        {coach.step === 1 ? t('Start') : t('Next')}
                    </TactileButton>
                )}
                <button
                    type="button"
                    onClick={() =>
                        router.visit(returnPath(url, create.url()), {
                            replace: true,
                        })
                    }
                    className="-me-2 inline-flex min-h-11 cursor-pointer items-center gap-1 rounded-sheet px-2 text-label text-link outline-none hover:bg-sheet-soft focus-visible:focus-table"
                >
                    <X className="size-5" aria-hidden />
                    {t('Leave guide')}
                </button>
            </div>
        </PaperPanel>
    );
}
