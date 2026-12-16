import { Info, Pause, Play } from 'lucide-react';
import { focusRing } from '@/components/game/controls';
import { t } from '@/lib/i18n';
import { cn } from '@/lib/utils';

const chip =
    'flex min-h-11 items-center rounded-sm bg-game-navy/70 px-2 text-xs text-white';

/**
 * The bottom corner over the city: pause while the city moves, and where the map comes from. The full sources open
 * from the "i"; the elevation notices are the licences' own words, so they are not translated.
 */
export function CityCorner({
    isRunning,
    isPaused,
    onTogglePause,
}: {
    isRunning: boolean;
    isPaused: boolean;
    onTogglePause: () => void;
}) {
    const ring = cn(
        focusRing,
        'focus-visible:ring-white focus-visible:ring-offset-game-navy',
    );

    // Below the hero on a phone, so it never covers the buttons however far the link wraps; in the corner on a desktop.
    return (
        <div className="relative z-20 flex max-w-full items-end gap-1 self-end p-2 lg:fixed lg:end-0 lg:bottom-0">
            {isRunning && (
                <button
                    type="button"
                    onClick={onTogglePause}
                    aria-label={
                        isPaused ? t('Play the city') : t('Pause the city')
                    }
                    className={cn(
                        chip,
                        'size-11 shrink-0 justify-center',
                        ring,
                    )}
                >
                    {isPaused ? (
                        <Play className="size-5" aria-hidden />
                    ) : (
                        <Pause className="size-5" aria-hidden />
                    )}
                </button>
            )}
            <a
                href="https://www.openstreetmap.org/copyright"
                className={cn(
                    chip,
                    'min-w-0 py-1 wrap-anywhere underline underline-offset-2',
                    ring,
                )}
            >
                {t('© OpenStreetMap contributors')}
            </a>
            <details className="group relative shrink-0">
                <summary
                    className={cn(
                        chip,
                        'size-11 cursor-pointer list-none justify-center [&::-webkit-details-marker]:hidden',
                        ring,
                    )}
                >
                    <Info className="size-5" aria-hidden />
                    <span className="sr-only">{t('Map sources')}</span>
                </summary>
                <ul className="absolute end-0 bottom-full mb-1 w-72 max-w-[calc(100vw-1rem)] space-y-1.5 rounded-sm bg-game-navy/90 p-3 text-xs text-white">
                    <li>{t('© OpenStreetMap contributors')}</li>
                    <li>Protomaps</li>
                    <li lang="sv">Höjdmodell 2022 © Göteborgs Stad (CC0)</li>
                    <li lang="en">
                        produced using Copernicus WorldDEM-30 © DLR e.V.
                        2010-2014 and © Airbus Defence and Space GmbH 2014-2018
                        provided under COPERNICUS by the European Union and ESA;
                        all rights reserved
                    </li>
                </ul>
            </details>
        </div>
    );
}
