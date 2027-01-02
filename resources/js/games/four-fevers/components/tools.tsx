import type { ReactNode } from 'react';
import { SoundButton } from '@/components/sound/sound-button';
import { TactileButton } from '@/components/table/tactile-button';
import { t } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { Shade } from './shade';
import { useArrowKeys } from './use-arrow-keys';

/** What is about the table and not about the turn. On a phone on its side the first two lie on the board. */
export function Tools({
    isWholeMap,
    isShaded,
    isSlipOpen,
    onToggleMap,
    onOpenCities,
}: {
    isWholeMap: boolean;
    /** Also in the shade they can be pressed. */
    isShaded: boolean;
    /** On a phone on its side the slip needs the board, so the two buttons that lie there go. */
    isSlipOpen: boolean;
    onToggleMap: () => void;
    onOpenCities: () => void;
}) {
    return (
        <div
            role="group"
            aria-label={t('Tools')}
            {...useArrowKeys()}
            className="grid auto-cols-fr grid-flow-col gap-2 @max-[21.25rem]/table:grid-flow-row @max-[21.25rem]/table:auto-rows-fr @max-[21.25rem]/table:grid-cols-2 @max-[21.25rem]/table:gap-1.5 four-fevers-side:contents"
        >
            <Tool
                isShaded={isShaded}
                onClick={onToggleMap}
                className={cn(
                    'four-fevers-side:self-end four-fevers-side:justify-self-start',
                    isSlipOpen && 'four-fevers-side:hidden',
                )}
            >
                {isWholeMap ? t('Close view') : t('Whole map')}
            </Tool>
            <Tool
                data-cities=""
                isShaded={isShaded}
                onClick={onOpenCities}
                className={cn(
                    // The mark of the guide lies on the map there.
                    'four-fevers-side:self-start four-fevers-side:justify-self-end four-fevers-side:[--guide-pointer:white]',
                    isSlipOpen && 'four-fevers-side:hidden',
                )}
            >
                {t('Cities')}
            </Tool>
            <div className="relative grid four-fevers-side:[grid-area:tools]">
                <SoundButton />
                <Shade isShaded={isShaded} className="rounded-enamel" />
            </div>
        </div>
    );
}

function Tool({
    isShaded,
    onClick,
    className,
    children,
    ...props
}: {
    isShaded: boolean;
    onClick: () => void;
    className: string;
    children: ReactNode;
}) {
    return (
        <div
            className={cn(
                'relative grid four-fevers-side:z-1 four-fevers-side:m-2 four-fevers-side:[grid-area:board]',
                className,
            )}
        >
            <TactileButton
                variant="white"
                onClick={onClick}
                className="min-h-11 px-2 whitespace-nowrap"
                {...props}
            >
                {children}
            </TactileButton>
            <Shade isShaded={isShaded} className="rounded-enamel" />
        </div>
    );
}
