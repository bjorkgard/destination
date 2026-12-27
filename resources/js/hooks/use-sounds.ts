import { useEffect, useEffectEvent, useSyncExternalStore } from 'react';
import {
    DEFAULT_SOUND,
    listenForPresses,
    playSound,
    soundChoice,
    subscribeToSound,
} from '@/lib/sound';
import type { SoundChoice } from '@/lib/sound';

/**
 * The sounds of a game, by name. The answer plays one now, or not at all when it cannot be heard.
 *
 * @example
 * import moveUrl from './move.mp3?url&no-inline';
 *
 * const play = useSounds({ move: moveUrl });
 */
export function useSounds<Name extends string>(
    files: Record<Name, string>,
): (name: Name) => void {
    const urls = useEffectEvent(() => Object.values<string>(files));

    useEffect(() => listenForPresses(() => urls()), []);

    return (name) => playSound(files[name]);
}

export function useSoundChoice(): SoundChoice {
    return useSyncExternalStore(
        subscribeToSound,
        soundChoice,
        () => DEFAULT_SOUND,
    );
}
