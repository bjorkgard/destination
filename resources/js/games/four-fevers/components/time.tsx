import { createContext, use } from 'react';
import { t } from '@/lib/i18n';
import { LAST_SECONDS } from '@/lib/lamp';
import { timeLabel } from '@/lib/live';
import { cn } from '@/lib/utils';

/** The seconds left for whom the open slip or sheet is about. Null when nobody has a clock, as always in a solo match. */
export const TimeContext = createContext<number | null>(null);

/** Whose time it is and how much is left, beside the title. The page reads it out at 30 and 10 seconds, and the timer for a screen reader is in the status line. */
export function SlipTime() {
    const seconds = use(TimeContext);

    return (
        seconds !== null && (
            <span
                className={cn(
                    'shrink-0 rounded-sheet px-1 text-label/5 font-semibold tabular-nums',
                    seconds <= LAST_SECONDS && 'bg-ink text-card-stock',
                )}
            >
                <span className="sr-only">{t('Time left')} </span>
                {timeLabel(seconds)}
            </span>
        )
    );
}
