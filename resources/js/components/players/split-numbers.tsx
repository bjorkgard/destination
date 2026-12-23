import { Check } from 'lucide-react';
import type { ReactNode } from 'react';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { t } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import type { Split, SplitStatistics } from '@/types/profile';

function splitName(split: Split): string {
    return split === 'people' ? t('With people') : t('Against bots');
}

/** Which split the numbers below are of. Only a sentence when all games are in one. */
export function SplitChoice({
    statistics,
    split,
    onChange,
    fillsWidth = false,
}: {
    statistics: Record<Split, Pick<SplitStatistics, 'games'>>;
    split: Split;
    onChange: (split: Split) => void;
    /** At every size, for a sheet beside something else. */
    fillsWidth?: boolean;
}) {
    const splits = ['people', 'bots'] as const;

    if (splits.some((each) => statistics[each].games === 0)) {
        return (
            <p className="text-body">
                {split === 'bots'
                    ? t('All games were against bots.')
                    : t('All games were with people.')}
            </p>
        );
    }

    return (
        <ToggleGroup
            type="single"
            variant="outline"
            aria-label={t('Show statistics for')}
            value={split}
            onValueChange={(next) => {
                if (next !== '') {
                    onChange(next as Split);
                }
            }}
            className={cn(
                'w-full items-stretch shadow-none! max-[20rem]:flex-col',
                !fillsWidth && 'sm:w-fit',
            )}
        >
            {splits.map((each) => (
                <ToggleGroupItem
                    key={each}
                    value={each}
                    className={cn(
                        'h-auto min-h-12 flex-1 border-line px-3 py-2 text-label whitespace-normal text-ink first:rounded-l-enamel last:rounded-r-enamel hover:text-ink data-[state=on]:bg-enamel-white data-[state=on]:text-key data-[state=on]:inset-ring-2 data-[state=on]:inset-ring-key max-[20rem]:rounded-enamel! max-[20rem]:border-l!',
                        !fillsWidth && 'sm:flex-none sm:px-4',
                    )}
                >
                    {each === split && (
                        <Check className="max-[20rem]:hidden" aria-hidden />
                    )}
                    {splitName(each)}
                    {`\u00a0·\u00a0${statistics[each].games}`}
                </ToggleGroupItem>
            ))}
        </ToggleGroup>
    );
}

/** One figure, for a dl. */
export function KeyNumber({
    label,
    children,
}: {
    label: string;
    children: ReactNode;
}) {
    return (
        <div className="flex flex-col-reverse justify-end gap-2">
            <dt className="text-small text-ink-soft">{label}</dt>
            <dd className="text-title tabular-nums">{children}</dd>
        </div>
    );
}
