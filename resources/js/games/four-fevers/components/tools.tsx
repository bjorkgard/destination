import type { ReactNode } from 'react';
import { SoundButton } from '@/components/sound/sound-button';
import { TactileButton } from '@/components/table/tactile-button';
import { t } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { useArrowKeys } from './use-arrow-keys';

/** What is about the table and not about the turn. On a phone on its side the first two lie on the board. */
export function Tools({
    isWholeMap,
    onToggleMap,
    onOpenCities,
}: {
    isWholeMap: boolean;
    onToggleMap: () => void;
    onOpenCities: () => void;
}) {
    return (
        <div
            role="group"
            aria-label={t('Tools')}
            {...useArrowKeys()}
            className="grid auto-cols-fr grid-flow-col gap-2 max-[340px]:grid-flow-row max-[340px]:auto-rows-fr max-[340px]:grid-cols-2 max-[340px]:gap-1.5 table-side:contents"
        >
            <Tool
                onClick={onToggleMap}
                className="table-side:self-end table-side:justify-self-start"
            >
                {isWholeMap ? t('Close view') : t('Whole map')}
            </Tool>
            <Tool
                onClick={onOpenCities}
                className="table-side:self-start table-side:justify-self-end"
            >
                {t('Cities')}
            </Tool>
            <SoundButton className="table-side:[grid-area:tools]" />
        </div>
    );
}

function Tool({
    onClick,
    className,
    children,
}: {
    onClick: () => void;
    className: string;
    children: ReactNode;
}) {
    return (
        <TactileButton
            variant="white"
            onClick={onClick}
            className={cn(
                'min-h-11 px-2 table-side:z-1 table-side:m-2 table-side:[grid-area:board]',
                className,
            )}
        >
            {children}
        </TactileButton>
    );
}
