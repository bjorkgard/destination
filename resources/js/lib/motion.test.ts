import {
    afterEach,
    beforeEach,
    describe,
    expect,
    it,
    vi,
} from 'vite-plus/test';
import {
    fly,
    glow,
    lift,
    move,
    roll,
    settle,
    settleInTurn,
    turn,
} from './motion';

const TOKENS: Record<string, string> = {
    '--time-lift': '160ms',
    // As the build writes 320ms and 420ms.
    '--time-move': '.32s',
    '--time-settle': '.42s',
    '--time-moment': '1.2s',
    '--ease-settle': 'cubic-bezier(.2, .9, .25, 1.15)',
};

const FROM = { translate: '0 -18px' };

let isReduced = false;

beforeEach(() => {
    isReduced = false;
    vi.stubGlobal('matchMedia', (query: string) => ({
        matches: query === '(prefers-reduced-motion: reduce)' && isReduced,
    }));
    vi.stubGlobal('getComputedStyle', () => ({
        getPropertyValue: (name: string) => TOKENS[name] ?? '',
    }));
});

afterEach(() => {
    vi.unstubAllGlobals();
});

/** An element that remembers what was started on it. */
function fakeElement() {
    const running: { finish: () => void }[] = [];
    const animate = vi.fn((_keyframes: unknown, _options: unknown) => {
        const animation = {
            finish: vi.fn(() => {
                running.splice(running.indexOf(animation), 1);
            }),
        };

        running.push(animation);

        return animation;
    });

    return {
        animate,
        running,
        element: {
            animate,
            getAnimations: () => [...running],
        } as unknown as Element,
    };
}

it('lifts, moves and settles from where the object was, at the times of the tokens', () => {
    const { element, animate } = fakeElement();

    lift(element, FROM);
    move(element, FROM);
    settle(element, FROM);

    expect(animate.mock.calls).toEqual([
        [[{ ...FROM, offset: 0 }], { duration: 160, easing: 'ease-out' }],
        [[{ ...FROM, offset: 0 }], { duration: 320, easing: 'ease-in-out' }],
        [
            [{ ...FROM, offset: 0 }],
            { duration: 420, easing: TOKENS['--ease-settle'] },
        ],
    ]);
});

it('finishes the old movement when a new one starts', () => {
    const { element, running } = fakeElement();

    lift(element, FROM);
    const [old] = running;
    settle(element, FROM);

    expect(old.finish).toHaveBeenCalledOnce();
    expect(running).toHaveLength(1);
});

it('does not move with reduced motion, but still ends what was moving', () => {
    const { element, animate, running } = fakeElement();

    lift(element, FROM);
    isReduced = true;
    settle(element, FROM);

    expect(animate).toHaveBeenCalledOnce();
    expect(running).toHaveLength(0);
});

it('waits at its start when it settles later, and not at all with reduced motion', () => {
    const { element, animate } = fakeElement();

    settle(element, FROM, 180);

    expect(animate.mock.calls).toEqual([
        [
            [{ ...FROM, offset: 0 }],
            {
                duration: 420,
                easing: TOKENS['--ease-settle'],
                delay: 180,
                fill: 'backwards',
            },
        ],
    ]);

    isReduced = true;
    settle(element, FROM, 180);

    expect(animate).toHaveBeenCalledOnce();
});

describe('things that land in turn', () => {
    /** When each of them starts, in the order they were given. */
    function startsOf(count: number): number[] {
        const things = Array.from({ length: count }, fakeElement);

        settleInTurn(things.map(({ element }) => ({ element, from: FROM })));

        return things.map(({ animate }) => {
            const [, options] = animate.mock.calls[0];

            return (options as { delay?: number }).delay ?? 0;
        });
    }

    it('start 60 ms apart', () => {
        expect(startsOf(0)).toEqual([]);
        expect(startsOf(1)).toEqual([0]);
        expect(startsOf(6)).toEqual([0, 60, 120, 180, 240, 300]);
    });

    it('come closer when they are many, so that the last one has landed within 1200 ms', () => {
        const starts = startsOf(278);

        expect(starts.at(-1)! + 420).toBeLessThanOrEqual(1200);
        expect(starts.at(-1)! + 420).toBeGreaterThan(1190);
        expect(new Set(starts).size).toBe(278);
        expect(starts).toEqual(starts.toSorted((a, b) => a - b));
    });
});

it('turns both sides around the vertical axis', () => {
    const [entering, leaving] = [fakeElement(), fakeElement()];

    turn(entering.element, leaving.element);

    for (const { animate } of [entering, leaving]) {
        expect(JSON.stringify(animate.mock.calls[0][0])).toContain('rotateY');
        expect(animate.mock.calls[0][1]).toMatchObject({ duration: 320 });
    }
});

it('fades the old side away in at most 120 ms with reduced motion', () => {
    const [entering, leaving] = [fakeElement(), fakeElement()];
    isReduced = true;

    turn(entering.element, leaving.element);

    expect(entering.animate).not.toHaveBeenCalled();
    expect(leaving.animate.mock.calls).toEqual([
        [{ opacity: [1, 0] }, { duration: 120, fill: 'forwards' }],
    ]);
});

it('rolls for at most 900 ms, and a new roll ends the old one', () => {
    const { element, animate, running } = fakeElement();

    roll(element, 'rotateX(720deg)', 'rotateX(0deg)');
    const [old] = running;
    roll(element, 'rotateX(720deg)', 'rotateX(90deg)');

    const [keyframes, options] = animate.mock.calls[0];

    expect(keyframes).toEqual({
        transform: ['rotateX(720deg)', 'rotateX(0deg)'],
    });
    expect((options as { duration: number }).duration).toBeLessThanOrEqual(900);
    expect(old.finish).toHaveBeenCalledOnce();
    expect(running).toHaveLength(1);
});

it('shows the side at once with reduced motion', () => {
    const { element, animate } = fakeElement();
    isReduced = true;

    expect(roll(element, 'rotateX(720deg)', 'rotateX(0deg)')).toBeNull();
    expect(animate).not.toHaveBeenCalled();
});

describe('glow', () => {
    type Light = {
        animate: ReturnType<typeof vi.fn>;
        animation: { onfinish?: () => void };
        remove: () => void;
    };

    let lights: Light[] = [];

    /** An object that keeps the light that is laid on it. */
    const object = {
        isConnected: true,
        append: (light: Light) => lights.push(light),
        querySelector: () => lights.at(-1) ?? null,
    } as unknown as Element;

    beforeEach(() => {
        lights = [];
        vi.stubGlobal('document', {
            createElement: () => {
                const animation = {};
                const light: Light & { dataset: object } = {
                    dataset: {},
                    animation,
                    animate: vi.fn(() => animation),
                    remove: () => lights.splice(lights.indexOf(light), 1),
                };

                return light;
            },
        });
    });

    it('comes and goes within one moment, and leaves nothing behind', () => {
        glow(object);

        expect(lights[0].animate.mock.calls).toEqual([
            [{ opacity: [0, 1, 0] }, { duration: 1200, easing: 'ease-in-out' }],
        ]);

        lights[0].animation.onfinish?.();

        expect(lights).toHaveLength(0);
    });

    it('does nothing on an object that has left the page', () => {
        glow({ isConnected: false } as Element);

        expect(lights).toHaveLength(0);
    });

    it('ends the old light when a new one comes', () => {
        glow(object);
        const [old] = lights;
        glow(object);

        expect(lights).toHaveLength(1);
        expect(lights[0]).not.toBe(old);
    });

    it('does not come with reduced motion, but still ends the old light', () => {
        glow(object);
        isReduced = true;
        glow(object);

        expect(lights).toHaveLength(0);
    });
});

describe('a copy that flies', () => {
    const FROM_BOX = { x: 900, y: 100, width: 60, height: 84 } as DOMRect;

    /** A copy with one marked child, and what became of it. */
    function fakeCopy() {
        const { element, animate, running } = fakeElement();
        const part = (names: string[]) => {
            const left = new Set(names);

            return {
                getAttributeNames: () => [...left],
                removeAttribute: (name: string) => left.delete(name),
                left,
            };
        };
        const child = part(['id', 'data-action', 'class']);
        const copy = Object.assign(
            element,
            part(['id', 'data-card', 'style']),
            {
                style: {} as Record<string, string>,
                inert: false,
                setAttribute: vi.fn(),
                querySelectorAll: () => [child],
                remove: () => laid.splice(laid.indexOf(copy), 1),
            },
        );

        return { copy, child, animate, running };
    }

    let laid: unknown[] = [];

    const layer = {
        append: (copy: unknown) => laid.push(copy),
    } as unknown as Element;

    /** 120 x 168 px, with its middle at 160, 684. */
    function start() {
        const fake = fakeCopy();
        const end = fly(
            {
                cloneNode: () => fake.copy,
                getBoundingClientRect: () => ({
                    x: 90,
                    y: 594,
                    width: 140,
                    height: 180,
                }),
                offsetWidth: 120,
                offsetHeight: 168,
            } as unknown as HTMLElement,
            FROM_BOX,
            layer,
        );

        return { ...fake, end };
    }

    beforeEach(() => {
        laid = [];
    });

    it('goes from the middle of one place to the middle of the other, at the size of each', () => {
        const { copy, animate } = start();

        expect(copy.style).toMatchObject({
            position: 'fixed',
            left: '100px',
            top: '600px',
            width: '120px',
            height: '168px',
        });
        expect(animate.mock.calls).toEqual([
            [
                [
                    {
                        translate: '770px -542px',
                        scale: 0.5,
                        rotate: '0deg',
                        offset: 0,
                    },
                ],
                { duration: 320, easing: 'ease-in-out' },
            ],
        ]);
    });

    it('is hidden from screen readers and has no ID and no data of its own', () => {
        const { copy, child } = start();

        expect(copy.setAttribute).toHaveBeenCalledWith('aria-hidden', 'true');
        expect(copy.inert).toBe(true);
        expect([...copy.left]).toEqual(['style']);
        expect([...child.left]).toEqual(['class']);
    });

    it('is taken away when it has landed, and when it is ended before that', () => {
        const { running } = start();

        expect(laid).toHaveLength(1);
        (running[0] as unknown as { onfinish: () => void }).onfinish();
        expect(laid).toHaveLength(0);

        start().end();
        expect(laid).toHaveLength(0);
    });

    it('never comes with reduced motion', () => {
        isReduced = true;
        start().end();

        expect(laid).toHaveLength(0);
    });
});
