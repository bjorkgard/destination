import { useEffect, useRef, useState } from 'react';
import { FALLBACK_KEY, readGates, sceneAllowed } from '@/lib/city/gates';
import type { CityScene } from '@/lib/city/scene';
import type { LightPhase } from '@/lib/city/sun';

/** still: only the image. showing: the city fades in over it. running: the image is gone. fallback: the image is back. */
export type CityState = 'still' | 'showing' | 'running' | 'fallback';

export const CITY_FADE = 600;

/**
 * The moving city behind a still. Its code loads after the page has, when the browser is idle, and only when every
 * gate passes. A stills render (a fixed phase) skips the gates and stays at the first moment; with a box it looks
 * straight down on it.
 */
export function useCity(
    still?: LightPhase,
    top?: [number, number, number, number],
) {
    const container = useRef<HTMLDivElement>(null);
    const scene = useRef<CityScene | null>(null);
    const [state, setState] = useState<CityState>('still');
    const [isPaused, setIsPaused] = useState(false);
    const [isLive, setIsLive] = useState(false);

    useEffect(() => {
        let isActive = true;
        let hasFallenBack = false;
        let timer = 0;
        let idle = 0;

        const dispose = () => {
            scene.current?.dispose();
            scene.current = null;
        };

        // The image comes back at once and fades in; WebGL is let go once it covers the city.
        const fallBack = () => {
            if (hasFallenBack || !isActive) {
                return;
            }

            hasFallenBack = true;

            try {
                sessionStorage.setItem(FALLBACK_KEY, '1');
            } catch {
                // Without storage the next page tries again, which is all that is lost.
            }

            setState('fallback');
            setIsLive(false);
            window.clearTimeout(timer);
            timer = window.setTimeout(dispose, CITY_FADE);
        };

        const load = async () => {
            if (still === undefined && !sceneAllowed(readGates())) {
                return;
            }

            try {
                const { startCity } = await import('@/lib/city/scene');

                if (!isActive || container.current === null) {
                    return;
                }

                const city = await startCity(container.current, {
                    phase: still,
                    isFrozen: still !== undefined,
                    top,
                    onReady: () => {
                        setState('showing');
                        timer = window.setTimeout(
                            () => setState('running'),
                            CITY_FADE,
                        );
                    },
                    onFail: fallBack,
                    onLive: setIsLive,
                });

                if (!isActive || hasFallenBack) {
                    city.dispose();
                } else {
                    scene.current = city;
                }
            } catch {
                fallBack();
            }
        };

        const whenIdle = () => {
            // Safari has no requestIdleCallback.
            idle =
                typeof window.requestIdleCallback === 'function'
                    ? window.requestIdleCallback(() => void load())
                    : window.setTimeout(() => void load(), 1);
        };

        if (document.readyState === 'complete') {
            whenIdle();
        } else {
            window.addEventListener('load', whenIdle, { once: true });
        }

        return () => {
            isActive = false;
            window.removeEventListener('load', whenIdle);

            if (typeof window.cancelIdleCallback === 'function') {
                window.cancelIdleCallback(idle);
            }

            window.clearTimeout(idle);
            window.clearTimeout(timer);
            dispose();
        };
    }, [still, top]);

    const togglePause = () => {
        scene.current?.setPaused(!isPaused);
        setIsPaused(!isPaused);
    };

    return { container, state, isPaused, isLive, togglePause };
}
