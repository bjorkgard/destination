import { Link, usePage } from '@inertiajs/react';
import { Info, X } from 'lucide-react';
import { useLayoutEffect, useRef } from 'react';
import { PaperPanel } from '@/components/table/paper-panel';
import { TactileButton } from '@/components/table/tactile-button';
import { returnPath } from '@/lib/guide';
import { t } from '@/lib/i18n';
import { howToPlay } from '@/routes/four-fevers';
import { create } from '@/routes/four-fevers/play';
import { GUIDE_STEPS, wayBack } from '../lib/guide';

/** Gets the focus on each new step, so that it is read out. */
export const COACH_TEXT_ID = 'coach-text';

const BUTTON = 'min-h-11 px-4 py-1.5';

/** What the strip says. `lead` names what the step is about. */
function stepText(step: number): { lead?: string; text: string } {
    switch (step) {
        case 1:
            return {
                lead: t('Welcome!'),
                text: t(
                    'You, Anna and Erik are a team against four fevers. You win together by finding four cures. This match has been going for a few turns. Nothing is saved.',
                ),
            };
        case 2:
            return {
                lead: t('Move:'),
                text: t(
                    'You have four actions each turn. Rotterdam has three pieces of Glass, and one more would be an outbreak. Press Rotterdam on the map, or find it under Cities, and go there.',
                ),
            };
        case 3:
            return {
                lead: t('Treat:'),
                text: t(
                    'Take away one piece of Glass. Then Rotterdam can take one more.',
                ),
            };
        case 4:
            return {
                text: t(
                    'A cure takes cards of one fever and a research station. You have three cards of Glass, and Anna has a fourth. Go back to her in Göteborg.',
                ),
            };
        case 5:
            return {
                lead: t('Share:'),
                text: t(
                    'In the same city you can hand over the card of that city. Ask Anna for Göteborg.',
                ),
            };
        case 6:
            return {
                text: t(
                    'Your four actions are used. Draw two cards. Among them there can be an epidemic, which makes the fevers spread faster.',
                ),
            };
        case 7:
            return {
                text: t(
                    'Now the fevers spread. Each card gives its city one more piece.',
                ),
            };
        case 8:
            return { text: t('Tunis got one piece. Turn the next card.') };
        case 9:
            return {
                lead: t('Outbreak!'),
                text: t(
                    'Havana was full, so the fever went to every city next to it. At the eighth outbreak the team loses.',
                ),
            };
        case 10:
            return {
                lead: t('Roles:'),
                text: t(
                    'Erik is the Medic. He took both pieces in Rotterdam with one action, where you need two. You are the Scientist: four cards are enough for a cure.',
                ),
            };
        case 11:
            return {
                lead: t('Cure:'),
                text: t(
                    'You have four cards of Glass and stand by a research station. Find the cure.',
                ),
            };
        default:
            return {
                lead: t('You found a cure!'),
                text: t(
                    'Three more and the team wins. You lose at the eighth outbreak, when a piece is needed and none of that fever is left, or when a player must draw and fewer than two cards are left.',
                ),
            };
    }
}

const nextLabel = (step: number) => (step === 1 ? t('Start') : t('Next'));

/** What to do instead. Null where nothing else can be done. */
function stepHint(step: number): string | null {
    switch (step) {
        case 1:
        case 10:
            return t('Read this first, and then press :button.', {
                button: nextLabel(step),
            });
        case 2:
            return t('Go to Rotterdam this time.');
        case 3:
            return t('Treat Glass in Rotterdam this time.');
        case 4:
            return t('Go to Göteborg this time.');
        case 5:
            return t('Ask Anna for the Göteborg card this time.');
        case 11:
            return t('Find the cure for Glass this time.');
        case GUIDE_STEPS:
            return t('The guide ends here. Start a real match to play on.');
        default:
            return null;
    }
}

/**
 * The strip of the guide: one thing at a time, above the table in every layout. Where the page scrolls it stays at the
 * top. The table takes the height that is left, by --match-height.
 */
export function Coach({
    step,
    hintNumber,
    isWaitingForMove,
    onNext,
    onRestart,
}: {
    step: number;
    /** Another one for each wrong press. Null without a hint. */
    hintNumber: number | null;
    /** Whether the step is ended by a move on the table, and not by a button here. */
    isWaitingForMove: boolean;
    onNext: () => void;
    onRestart: () => void;
}) {
    const { url } = usePage();
    const strip = useRef<HTMLDivElement>(null);
    const rules = howToPlay({ query: wayBack(url) });
    const { lead, text } = stepText(step);
    const hint = hintNumber === null ? null : stepHint(step);
    const isAtEnd = step === GUIDE_STEPS;

    // Before the browser shows it, so that the board gets its size once. On the page itself, for all that scrolls into view.
    useLayoutEffect(() => {
        const { current: paper } = strip;
        const { style } = document.documentElement;
        const measure = () => {
            const height = `${paper!.offsetHeight}px`;

            style.setProperty('--match-height', `calc(100dvh - ${height})`);
            style.setProperty('scroll-padding-top', height);
        };
        const sizes = new ResizeObserver(measure);

        measure();
        sizes.observe(paper!);

        return () => {
            sizes.disconnect();
            style.removeProperty('--match-height');
            style.removeProperty('scroll-padding-top');
        };
    }, []);

    return (
        <PaperPanel
            ref={strip}
            data-coach=""
            role="region"
            aria-label={t('How to play')}
            className="sticky top-0 z-3 grid grid-cols-[1fr_auto_auto] items-center gap-x-2 rounded-none px-3 py-1 min-[35rem]:grid-cols-[minmax(0,1fr)_auto_auto] min-[40rem]:px-6"
        >
            <p className="text-small text-ink-soft">
                {t('Step :n of :total', { n: step, total: GUIDE_STEPS })}
            </p>
            <div className="col-span-full row-start-2 max-h-[max(6rem,35dvh)] max-w-[68rem] overflow-y-auto pb-1 min-[35rem]:col-span-1">
                <p
                    // A new element for each step, so that the focus reads it out.
                    key={step}
                    id={COACH_TEXT_ID}
                    tabIndex={-1}
                    className="rounded-sheet text-label/5 font-normal outline-none focus-visible:focus-table-inset"
                >
                    {lead !== undefined && (
                        <b className="font-semibold">{lead} </b>
                    )}
                    {text}
                </p>
                <div role="status" data-hint="">
                    {hint !== null && (
                        <p
                            // A new element each time, so that the same hint is read out again.
                            key={hintNumber}
                            className="flex items-start gap-1.5 pt-1 text-label/5"
                        >
                            <Info
                                className="mt-0.5 size-4 shrink-0"
                                aria-hidden
                            />
                            {hint}
                        </p>
                    )}
                </div>
            </div>
            {/* After the text for the keyboard, as they answer it. */}
            {isAtEnd ? (
                <div className="col-span-full row-start-3 flex flex-wrap gap-2 pb-1">
                    <TactileButton href={create()} className={BUTTON}>
                        {t('Start a real match')}
                    </TactileButton>
                    <TactileButton
                        variant="white"
                        onClick={onRestart}
                        className={BUTTON}
                    >
                        {t('Play again')}
                    </TactileButton>
                    <TactileButton
                        variant="white"
                        href={rules}
                        className={BUTTON}
                    >
                        {t('The rules')}
                    </TactileButton>
                </div>
            ) : (
                !isWaitingForMove && (
                    <TactileButton
                        data-guide-pointer=""
                        onClick={onNext}
                        // The strip has 5 px for its mark above, and on a phone the text lies right under it.
                        className={`${BUTTON} col-start-2 row-start-1 [--guide-pointer-gap:2px] max-[35rem]:mb-1.5 min-[35rem]:row-span-2`}
                    >
                        {nextLabel(step)}
                    </TactileButton>
                )
            )}
            <Link
                href={returnPath(url, howToPlay.url())}
                replace
                className="col-start-3 row-start-1 -me-2 inline-flex min-h-11 items-center gap-1 rounded-sheet px-2 text-label text-link outline-none hover:bg-sheet-soft focus-visible:focus-table min-[35rem]:row-span-2"
            >
                <X className="size-5" aria-hidden />
                {t('Leave guide')}
            </Link>
        </PaperPanel>
    );
}
