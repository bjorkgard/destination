import { Volume2, VolumeX } from 'lucide-react';
import { TactileButton } from '@/components/table/tactile-button';
import { useSoundChoice } from '@/hooks/use-sounds';
import { t } from '@/lib/i18n';
import { chooseSound } from '@/lib/sound';
import { cn } from '@/lib/utils';

/**
 * Turns sound on and off, for every game in this browser. A game with sounds always has it in view in a match.
 *
 * @example
 * <SoundButton />
 */
export function SoundButton({ className }: { className?: string }) {
    const { isOn } = useSoundChoice();
    const Loudspeaker = isOn ? Volume2 : VolumeX;

    return (
        <TactileButton
            variant="white"
            role="switch"
            aria-checked={isOn}
            aria-label={t('Sound')}
            onClick={() => chooseSound({ isOn: !isOn })}
            className={cn('min-h-11 px-2', className)}
        >
            <Loudspeaker className="size-6" aria-hidden />
        </TactileButton>
    );
}
