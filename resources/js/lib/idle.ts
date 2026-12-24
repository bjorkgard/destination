/** Runs something when the browser is idle, once the target has loaded. Returns a function that cancels it. */
export function onceLoadedAndIdle(
    target: EventTarget,
    isLoaded: boolean,
    run: () => void,
): () => void {
    let cancel = () => {};

    const waitForIdle = () => {
        // Safari has no requestIdleCallback.
        if (typeof window.requestIdleCallback === 'function') {
            const idle = window.requestIdleCallback(() => run());
            cancel = () => window.cancelIdleCallback(idle);
        } else {
            const timer = window.setTimeout(run, 1);
            cancel = () => window.clearTimeout(timer);
        }
    };

    if (isLoaded) {
        waitForIdle();
    } else {
        target.addEventListener('load', waitForIdle, { once: true });
    }

    return () => {
        target.removeEventListener('load', waitForIdle);
        cancel();
    };
}
