import { Link, usePage } from '@inertiajs/react';
import { CircleHelp } from 'lucide-react';
import { GameButton, LinkButton, focusRing } from '@/components/game/controls';
import { focusPageHeading } from '@/components/rooms/page-heading';
import {
    rememberGuideOffered,
    useIsGuideOffered,
} from '@/hooks/use-guide-offer';
import { cn } from '@/lib/utils';
import { howToPlay as show } from '@/routes/destination-goteborg';
import { t } from '@/lib/i18n';

const OFFER_HEADING_ID = 'guide-offer-heading';

/** The guide, with the way back to this page. */
export function useGuideHref() {
    return show({ query: { from: usePage().url } });
}

/** Offered once per browser, in place at the top of a start page. It never stands in the way of starting. */
export function GuideOffer() {
    const isOffered = useIsGuideOffered();
    const href = useGuideHref();

    if (isOffered) {
        return null;
    }

    return (
        <section
            aria-labelledby={OFFER_HEADING_ID}
            className="flex flex-col gap-2 rounded-[10px] bg-game-tint p-4"
        >
            <h2 id={OFFER_HEADING_ID} className="text-base/5.5 font-semibold">
                {t('New to the game?')}
            </h2>
            <p>
                {t(
                    'Play a short guided game against two bots first. It takes about three minutes and saves nothing.',
                )}
            </p>
            <div className="mt-1 flex flex-wrap gap-2">
                <LinkButton href={href} onClick={rememberGuideOffered}>
                    {t('Play the guide')}
                </LinkButton>
                <GameButton
                    variant="outline"
                    onClick={() => {
                        focusPageHeading();
                        rememberGuideOffered();
                    }}
                >
                    {t('No, thanks')}
                </GameButton>
            </div>
        </section>
    );
}

export function HowToPlayLink() {
    return (
        <Link
            href={useGuideHref()}
            className={cn(
                'inline-flex min-h-11 items-center gap-2 self-start rounded-md text-base font-medium text-game-blue underline underline-offset-4',
                focusRing,
            )}
        >
            <CircleHelp className="size-5 shrink-0" aria-hidden />
            {t('How to play')}
        </Link>
    );
}
