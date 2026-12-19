import { router, usePage } from '@inertiajs/react';
import { Info, X } from 'lucide-react';
import { GameButton, LinkButton, focusRing } from '@/components/game/controls';
import { GUIDE_STEPS, returnPath } from '@/lib/guide';
import type { Coach } from '@/lib/guide';
import { cn } from '@/lib/utils';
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

/** Takes the place of the recap line in the guide. */
export function CoachBanner({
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

    return (
        <section
            aria-label={t('How to play')}
            className="flex shrink-0 flex-col gap-2 bg-game-tint p-4 max-lg:py-2"
        >
            <div className="-my-2 flex items-center justify-between gap-2">
                <p className="text-xs font-medium text-game-muted">
                    {t('Step :n of :total', {
                        n: coach.step,
                        total: GUIDE_STEPS,
                    })}
                </p>
                <GameButton
                    variant="ghost"
                    onClick={() =>
                        router.visit(returnPath(url, create.url()), {
                            replace: true,
                        })
                    }
                    className="-me-2 px-2 has-[>svg]:px-2"
                >
                    <X className="size-5" aria-hidden />
                    {t('Leave guide')}
                </GameButton>
            </div>
            <p
                // A new element for each text, so that the focus reads it out.
                key={`${coach.step}-${isBotsPlaying}`}
                id={COACH_TEXT_ID}
                tabIndex={-1}
                className={cn('rounded-sm text-base/5.5', focusRing)}
            >
                {isBotsPlaying ? botText(coach.step) : stepText(coach.step)}
            </p>
            <div role="status">
                {hint !== null && (
                    <p className="flex items-start gap-2 text-sm font-medium text-game-navy">
                        <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
                        {hint}
                    </p>
                )}
            </div>
            {!isBotsPlaying && !isWaitingForMove && (
                <div className="flex flex-wrap gap-2">
                    {coach.step === GUIDE_STEPS ? (
                        <>
                            <LinkButton href={create()} replace>
                                {t('Start a real game')}
                            </LinkButton>
                            <GameButton variant="outline" onClick={onRestart}>
                                {t('Play again')}
                            </GameButton>
                        </>
                    ) : (
                        <GameButton onClick={onReadOn}>
                            {coach.step === 1 ? t('Start') : t('Next')}
                        </GameButton>
                    )}
                </div>
            )}
        </section>
    );
}
