import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { afterEach, beforeEach, expect, it, vi } from 'vite-plus/test';

// The script that starts the held scripts is written in the HTML, so it is read from there and run.
const view = readFileSync(
    new URL('../../views/app.blade.php', import.meta.url),
    'utf8',
);
const [, script] =
    /@if \(\$isLanding\)[\s\S]*?<script>([\s\S]*?)<\/script>/.exec(view)!;

const addresses = ['/build/app.js', '/build/landing.js'];

class Picture {}

class Page extends EventTarget {
    readyState = 'complete';
    started: object[] = [];
    held = addresses.map((src) => ({
        src,
        replaceWith: (made: object) => {
            this.held = this.held.filter((one) => one.src !== src);
            this.started.push(made);
        },
    }));

    // A load or an error does not bubble, so the document hears only those it catches on the way down.
    addEventListener(
        type: string,
        listener: EventListener,
        options?: AddEventListenerOptions,
    ) {
        if (options?.capture || !['load', 'error'].includes(type)) {
            super.addEventListener(type, listener, options);
        }
    }

    querySelectorAll(selector: string) {
        return selector === 'script[data-held]' ? this.held : [];
    }

    createElement(tag: string) {
        return { tag };
    }

    fire(type: string, target: object = this) {
        const event = new Event(type);
        Object.defineProperty(event, 'target', { value: target });
        this.dispatchEvent(event);
    }
}

function run(readyState = 'complete') {
    const page = new Page();
    page.readyState = readyState;
    runInNewContext(script, {
        document: page,
        HTMLImageElement: Picture,
        AbortController,
        setTimeout,
    });

    return page;
}

beforeEach(() => {
    vi.useFakeTimers();
});

afterEach(() => {
    vi.useRealTimers();
});

it.each<[string, string, (page: Page) => void]>([
    [
        'the picture has loaded',
        'complete',
        (page) => page.fire('load', new Picture()),
    ],
    [
        'the picture has failed',
        'complete',
        (page) => page.fire('error', new Picture()),
    ],
    ['two seconds have passed', 'complete', () => vi.advanceTimersByTime(2000)],
    [
        'the picture came before the end of the HTML, which has now come',
        'loading',
        (page) => {
            page.fire('load', new Picture());
            expect(page.started).toEqual([]);
            page.readyState = 'interactive';
            page.fire('DOMContentLoaded');
        },
    ],
])('starts the held scripts once when %s', (_when, readyState, trigger) => {
    const page = run(readyState);
    const scripts = addresses.map((src) => ({
        tag: 'script',
        type: 'module',
        async: false,
        src,
    }));

    expect(page.started).toEqual([]);
    trigger(page);
    expect(page.started).toEqual(scripts);

    page.fire('load', new Picture());
    page.fire('error', new Picture());
    page.fire('DOMContentLoaded');
    vi.runAllTimers();
    expect(page.started).toEqual(scripts);
});

it('does not start them for the load or the failure of anything else', () => {
    const page = run();

    page.fire('load', {});
    page.fire('error', {});

    expect(page.started).toEqual([]);
});
