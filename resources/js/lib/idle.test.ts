import { afterEach, beforeEach, expect, it, vi } from 'vite-plus/test';
import { onceLoadedAndIdle } from './idle';

beforeEach(() => {
    vi.useFakeTimers();
});

afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
});

/** Each browser runs what waits when the clock moves on. Their numbers are the same on purpose. */
function stubBrowser(hasIdle: boolean) {
    const idle = new Map<number, () => void>();
    const cancelIdleCallback = vi.fn((id: number) => void idle.delete(id));

    vi.stubGlobal('window', {
        setTimeout,
        clearTimeout: vi.fn(clearTimeout),
        ...(hasIdle && {
            requestIdleCallback: (run: () => void) => {
                idle.set(1, run);
                setTimeout(() => idle.get(1)?.(), 1);

                return 1;
            },
            cancelIdleCallback,
        }),
    });

    return { cancelIdleCallback, clearTimeout: window.clearTimeout };
}

it.each([
    ['with idle callbacks', true],
    ['without them, as Safari', false],
])('in a browser %s', (_kind, hasIdle) => {
    stubBrowser(hasIdle);
    const run = vi.fn();
    const target = new EventTarget();

    onceLoadedAndIdle(target, true, run);
    expect(run).not.toHaveBeenCalled();
    vi.runAllTimers();
    expect(run).toHaveBeenCalledTimes(1);

    // What has not loaded is waited for, and only its first load counts.
    onceLoadedAndIdle(target, false, run);
    vi.runAllTimers();
    expect(run).toHaveBeenCalledTimes(1);
    target.dispatchEvent(new Event('load'));
    target.dispatchEvent(new Event('load'));
    vi.runAllTimers();
    expect(run).toHaveBeenCalledTimes(2);

    // Cancelled before the load, and between the load and the idle moment.
    onceLoadedAndIdle(target, false, run)();
    target.dispatchEvent(new Event('load'));
    vi.runAllTimers();
    onceLoadedAndIdle(target, true, run)();
    vi.runAllTimers();
    expect(run).toHaveBeenCalledTimes(2);
});

it('cancels an idle callback as one, and not the timer that has the same number', () => {
    const browser = stubBrowser(true);

    onceLoadedAndIdle(new EventTarget(), true, () => {})();

    expect(browser.cancelIdleCallback).toHaveBeenCalledWith(1);
    expect(browser.clearTimeout).not.toHaveBeenCalled();
});
