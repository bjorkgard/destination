import type { ReactNode } from 'react';
import { SheetChoice } from '@/components/table/sheet-choice';
import { t } from '@/lib/i18n';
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
        <SheetChoice
            label={t('Show statistics for')}
            value={split}
            onChange={onChange}
            fillsWidth={fillsWidth}
            options={splits.map((each) => ({
                value: each,
                label: `${splitName(each)}\u00a0·\u00a0${statistics[each].games}`,
            }))}
        />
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
