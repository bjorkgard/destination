import { describe, expect, it, vi } from 'vite-plus/test';
import {
    createFpsWatch,
    motionAllowed,
    restartWhenShown,
    sceneAllowed,
} from './gates';
import type { FpsWatch } from './gates';

const ok = {
    hasWebGL2: true,
    reducedMotion: false,
    saveData: false,
    reducedData: false,
    fellBack: false,
};

describe('sceneAllowed', () => {
    it('loads the city when every gate passes', () => {
        expect(sceneAllowed(ok)).toBe(true);
    });

    it.each(Object.keys(ok).map((gate) => [gate]))(
        'keeps the still when %s says so',
        (gate) => {
            expect(sceneAllowed({ ...ok, [gate]: gate !== 'hasWebGL2' })).toBe(
                false,
            );
        },
    );
});

describe('motionAllowed', () => {
    const { hasWebGL2: _onlyForScenes, ...others } = ok;

    it('needs no WebGL', () => {
        expect(motionAllowed(others)).toBe(true);
    });

    it.each(Object.keys(others).map((gate) => [gate]))(
        'keeps the still when %s says so',
        (gate) => {
            expect(motionAllowed({ ...others, [gate]: true })).toBe(false);
        },
    );
});

describe('createFpsWatch', () => {
    /** Feeds frames at a rate for a number of seconds, from a start time in ms. Tells when the watch gave up. */
    function run(
        watch: FpsWatch,
        fps: number,
        seconds: number,
        from = 0,
    ): number | null {
        for (let now = from; now <= from + seconds * 1000; now += 1000 / fps) {
            if (watch.frame(now)) {
                return now;
            }
        }

        return null;
    }

    it('gives up after a 3 s warm-up and 5 slow seconds in a row', () => {
        const watch = createFpsWatch();
        const at = run(watch, 20, 20);

        expect(at).not.toBeNull();
        expect(at!).toBeGreaterThanOrEqual(8000);
        expect(at!).toBeLessThan(9100);
    });

    it('ignores a slow warm-up', () => {
        const watch = createFpsWatch();

        expect(run(watch, 10, 3)).toBeNull();
        expect(run(watch, 60, 10, 3001)).toBeNull();
    });

    it('starts counting again after a fast second', () => {
        const watch = createFpsWatch();

        expect(run(watch, 60, 3)).toBeNull();
        expect(run(watch, 20, 4, 3001)).toBeNull();
        expect(run(watch, 60, 1, 7002)).toBeNull();
        expect(run(watch, 20, 4.5, 8003)).toBeNull();
    });

    it('does not count the time a hidden or paused tab draws nothing', () => {
        const watch = createFpsWatch();

        expect(run(watch, 60, 4)).toBeNull();
        watch.restart();
        expect(run(watch, 60, 10, 60_000)).toBeNull();
    });

    it.each([1001, 1500, 2000])(
        'gives up on a visible tab that draws a frame every %i ms',
        (gap) => {
            const watch = createFpsWatch();
            const at = run(watch, 1000 / gap, 30);

            expect(at).not.toBeNull();
            expect(at!).toBeLessThan(12_000);
        },
    );

    it('counts a long gap on a visible tab as slow seconds', () => {
        const watch = createFpsWatch();

        expect(run(watch, 60, 4)).toBeNull();
        expect(watch.frame(10_000)).toBe(true);
    });
});

describe('restartWhenShown', () => {
    /** A page whose visibility the test sets, like document. */
    function page(): EventTarget & {
        visibilityState: DocumentVisibilityState;
    } {
        return Object.assign(new EventTarget(), {
            visibilityState: 'visible' as DocumentVisibilityState,
        });
    }

    it('starts the warm-up again when a hidden tab shows again, and stops listening when removed', () => {
        const target = page();
        const watch = createFpsWatch();
        const restart = vi.spyOn(watch, 'restart');
        const stop = restartWhenShown(watch, target);

        target.visibilityState = 'hidden';
        target.dispatchEvent(new Event('visibilitychange'));
        expect(restart).not.toHaveBeenCalled();

        target.visibilityState = 'visible';
        target.dispatchEvent(new Event('visibilitychange'));
        expect(restart).toHaveBeenCalledTimes(1);

        stop();
        target.dispatchEvent(new Event('visibilitychange'));
        expect(restart).toHaveBeenCalledTimes(1);
    });

    it('lets a long hidden gap pass without giving up', () => {
        const target = page();
        const watch = createFpsWatch();
        restartWhenShown(watch, target);

        for (let now = 0; now <= 4000; now += 1000 / 60) {
            watch.frame(now);
        }

        target.visibilityState = 'hidden';
        target.dispatchEvent(new Event('visibilitychange'));
        target.visibilityState = 'visible';
        target.dispatchEvent(new Event('visibilitychange'));

        expect(watch.frame(60_000)).toBe(false);
    });
});
