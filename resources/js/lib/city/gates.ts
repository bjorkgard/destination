/** Set when the city ran too slowly or failed, so that the rest of the visit keeps the still. */
export const FALLBACK_KEY = 'city-fallback';

export type Gates = {
    hasWebGL2: boolean;
    reducedMotion: boolean;
    saveData: boolean;
    reducedData: boolean;
    fellBack: boolean;
};

/** Whether the moving city may load at all. Any gate that fails keeps the still, and no scene code is fetched. */
export function sceneAllowed({ hasWebGL2, ...others }: Gates): boolean {
    return hasWebGL2 && motionAllowed(others);
}

/** The same for what moves without WebGL. */
export function motionAllowed(gates: Omit<Gates, 'hasWebGL2'>): boolean {
    return (
        !gates.reducedMotion &&
        !gates.saveData &&
        !gates.reducedData &&
        !gates.fellBack
    );
}

export function readGates(): Gates {
    const others = readMotionGates();
    const probe = document.createElement('canvas').getContext('webgl2');
    // Browsers allow few live contexts; the probe gives its own back at once.
    probe?.getExtension('WEBGL_lose_context')?.loseContext();

    return { hasWebGL2: probe !== null, ...others };
}

/** The gates that need no WebGL context. */
export function readMotionGates(): Omit<Gates, 'hasWebGL2'> {
    const connection = (
        navigator as Navigator & { connection?: { saveData?: boolean } }
    ).connection;
    let fellBack = true;

    try {
        fellBack = sessionStorage.getItem(FALLBACK_KEY) !== null;
    } catch {
        // Storage that is blocked cannot remember a fallback either; the gates below still apply.
        fellBack = false;
    }

    return {
        reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
        saveData: connection?.saveData === true,
        reducedData: matchMedia('(prefers-reduced-data: reduce)').matches,
        fellBack,
    };
}

const WARM_UP = 3000;
const WINDOW = 1000;
const SLOW_FPS = 30;
const SLOW_WINDOWS = 5;

export type FpsWatch = {
    /** Call with the time of every frame; true once the city should give up. */
    frame: (now: number) => boolean;
    /** Starts the warm-up again, when the tab shows again or the city plays after a pause. */
    restart: () => void;
};

/**
 * Watches the frame rate: after a 3 s warm-up, five 1 s windows in a row under 30 fps tell it to give up. A window
 * with no frame at all is slow too, so a device that draws less than once a second still gives up. Only the caller
 * knows when nothing was drawn on purpose (a hidden tab, a pause), and calls restart().
 */
export function createFpsWatch(): FpsWatch {
    let windowStart: number | null = null;
    let frames = 0;
    let slow = 0;

    return {
        restart() {
            windowStart = null;
        },
        frame(now) {
            if (windowStart === null) {
                windowStart = now + WARM_UP;
                frames = 0;
                slow = 0;
            }

            if (now < windowStart) {
                return false;
            }

            if (now - windowStart >= WINDOW) {
                const passed = Math.floor((now - windowStart) / WINDOW);

                // The window that just closed, then every whole window since without a frame.
                slow = (frames < SLOW_FPS ? slow + 1 : 0) + passed - 1;
                windowStart += passed * WINDOW;
                frames = 0;
            }

            frames++;

            return slow >= SLOW_WINDOWS;
        },
    };
}

/**
 * A hidden tab draws nothing on purpose, so the watch starts its warm-up again when the tab shows. Returns a function
 * that stops listening.
 */
export function restartWhenShown(
    watch: FpsWatch,
    target: EventTarget & {
        visibilityState: DocumentVisibilityState;
    } = document,
): () => void {
    const onChange = () => {
        if (target.visibilityState === 'visible') {
            watch.restart();
        }
    };

    target.addEventListener('visibilitychange', onChange);

    return () => target.removeEventListener('visibilitychange', onChange);
}
