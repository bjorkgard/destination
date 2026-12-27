import { Check } from 'lucide-react';
import { useId } from 'react';
import {
    DropdownMenuGroup,
    DropdownMenuItem,
    DropdownMenuLabel,
} from '@/components/ui/dropdown-menu';
import { useSoundChoice } from '@/hooks/use-sounds';
import { t } from '@/lib/i18n';
import { chooseSound } from '@/lib/sound';
import type { SoundLevel } from '@/lib/sound';
import { cn } from '@/lib/utils';

/**
 * The volume, as rows in the menu of a game. It is the same for every game in this browser.
 *
 * @example
 * <DropdownMenuContent>
 *     <SoundVolume />
 * </DropdownMenuContent>
 */
export function SoundVolume() {
    const { volume } = useSoundChoice();
    const labelId = useId();
    const levels: { level: SoundLevel; name: string }[] = [
        { level: 'low', name: t('Low') },
        { level: 'medium', name: t('Medium') },
        { level: 'high', name: t('High') },
    ];

    return (
        <DropdownMenuGroup aria-labelledby={labelId}>
            <DropdownMenuLabel
                id={labelId}
                className="pb-0 text-small text-ink-soft"
            >
                {t('Volume')}
            </DropdownMenuLabel>
            {levels.map(({ level, name }) => {
                const isChosen = level === volume;

                return (
                    <DropdownMenuItem
                        key={level}
                        role="menuitemradio"
                        aria-checked={isChosen}
                        // The menu stays open, so that levels can be compared.
                        onSelect={(event) => {
                            event.preventDefault();
                            chooseSound({ volume: level });
                        }}
                        className={cn(isChosen && 'bg-sheet-soft')}
                    >
                        {name}
                        {isChosen && (
                            <Check className="ms-auto text-ink" aria-hidden />
                        )}
                    </DropdownMenuItem>
                );
            })}
        </DropdownMenuGroup>
    );
}
