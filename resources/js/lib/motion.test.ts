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
    flyAway,
    glow,
    lift,
    move,
    nudge,
    roll,
    settle,
    startsInTurn,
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

it('moves for as long as it is told', () => {
    const { element, animate } = fakeElement();

    move(element, FROM, 200);

    expect(animate.mock.calls[0][1]).toMatchObject({ duration: 200 });
});

it('can be ended before it has settled', () => {
    const { element, running } = fakeElement();
    const end = settle(element, FROM, 180);
    const [animation] = running;

    end();

    expect(animation.finish).toHaveBeenCalledOnce();
});

describe('a nudge', () => {
    it('goes up 6 px and back once, and can be ended', () => {
        const { element, animate, running } = fakeElement();
        const end = nudge(element);

        expect(animate.mock.calls).toEqual([
            [
                { translate: ['0 0', '0 -6px', '0 0'] },
                { duration: 420, easing: 'ease-in-out' },
            ],
        ]);

        end();

        expect(running).toHaveLength(0);
    });

    it('does not come with reduced motion', () => {
        const { element, animate } = fakeElement();
        isReduced = true;
        nudge(element)();

        expect(animate).not.toHaveBeenCalled();
    });
});

describe('things that start in turn', () => {
    const { element } = fakeElement();
    const lands = { moves: '--time-settle' } as const;
    /** Leaves when the one before it has landed. */
    const leaves = { waits: '--time-settle', moves: '--time-move' } as const;

    it('start 60 ms apart', () => {
        expect(startsInTurn(element, [])).toEqual([]);
        expect(startsInTurn(element, [lands])).toEqual([0]);
        expect(startsInTurn(element, Array(6).fill(lands))).toEqual([
            0, 60, 120, 180, 240, 300,
        ]);
    });

    it('come closer together when something else has taken a part of the moment', () => {
        const starts = startsInTurn(element, Array(8).fill(lands), 500);

        expect(starts.at(-1)! + 420).toBeLessThanOrEqual(700);
        expect(new Set(starts).size).toBe(8);
    });

    it('can wait for what came before them to land', () => {
        expect(startsInTurn(element, [lands, lands, leaves, lands])).toEqual([
            0, 60, 540, 180,
        ]);
    });

    it.each([
        ['that land', lands, 420],
        ['that leave after others', leaves, 320],
    ])(
        'come closer when %s are many, so that all has ended within 1200 ms',
        (_, thing, time) => {
            const starts = startsInTurn(element, Array(278).fill(thing));

            expect(starts.at(-1)! + time).toBeLessThanOrEqual(1200.001);
            expect(starts.at(-1)! + time).toBeGreaterThan(1190);
            expect(new Set(starts).size).toBe(278);
            expect(starts).toEqual(starts.toSorted((a, b) => a - b));
        },
    );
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
        className?: string;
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

    it('lies around an object, or on it when others lie close', () => {
        glow(object);
        expect(lights[0].className).toContain('shadow-[0_0_24px');

        glow(object, true);
        expect(lights[0].className).toContain('shadow-[inset_0_0_24px');
    });

    it('comes and goes within one moment, and leaves nothing behind', () => {
        glow(object);

        expect(lights[0].animate.mock.calls).toEqual([
            [{ opacity: [0, 1, 0] }, { duration: 1200, easing: 'ease-in-out' }],
        ]);

        lights[0].animation.onfinish?.();

        expect(lights).toHaveLength(0);
    });

    it('can be ended early', () => {
        glow(object)();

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
        const front = Object.assign(fakeElement(), { after: vi.fn() });
        Object.assign(front, front.element);
        const copy = Object.assign(
            element,
            part(['id', 'data-card', 'style']),
            {
                style: {} as Record<string, string>,
                inert: false,
                setAttribute: vi.fn(),
                querySelectorAll: () => [child],
                querySelector: (selector: string) =>
                    selector === '[data-side]' ? front : null,
                remove: () => laid.splice(laid.indexOf(copy), 1),
            },
        );

        return { copy, child, front, animate, running };
    }

    let laid: unknown[] = [];

    const tab = { hidden: false };
    const layer = {
        append: (copy: unknown) => laid.push(copy),
        ownerDocument: tab,
    } as unknown as Element;

    /** 120 x 168 px unless it lies on its side, with its middle at 160, 684. */
    function start(
        back?: Element,
        from = FROM_BOX,
        [offsetWidth, offsetHeight]: number[] = [120, 168],
    ) {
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
                offsetWidth,
                offsetHeight,
            } as unknown as HTMLElement,
            from,
            layer,
            back,
        );

        return { ...fake, end };
    }

    beforeEach(() => {
        laid = [];
        tab.hidden = false;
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
                { duration: 320, easing: 'ease-in-out', fill: 'forwards' },
            ],
        ]);
    });

    it.each([
        // Its short side is the width of the card that stands, and its top points to the left.
        ['on its side to standing', [84, 60], [120, 168], 0.5, '-90deg'],
        ['standing to standing', [60, 84], [120, 168], 0.5, '0deg'],
        ['on its side to on its side', [84, 60], [168, 120], 0.5, '0deg'],
        ['a square to standing', [60.00001, 60], [120, 168], 0.5, '0deg'],
        ['on its side to a square', [84, 60], [120, 120], 0.7, '0deg'],
    ])(
        'starts as the thing it leaves lies: %s',
        (_, [width, height], size, scale, rotate) => {
            const { animate } = start(
                undefined,
                { x: 0, y: 0, width, height } as DOMRect,
                size,
            );
            const [from] = animate.mock.calls[0][0] as Keyframe[];

            expect(from).toMatchObject({ rotate, offset: 0 });
            expect(from.scale).toBeCloseTo(scale);
        },
    );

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

    it('never comes with reduced motion, nor in a hidden tab', () => {
        isReduced = true;
        start().end();
        isReduced = false;
        tab.hidden = true;
        start().end();

        expect(laid).toHaveLength(0);
    });

    it('turns over on the way when it brings a back, and shows its face when it lands', () => {
        const back = fakeElement();
        const { front, animate } = start(back.element);
        const [[turning, options]] = front.animate.mock.calls;
        const [[leaving]] = back.animate.mock.calls;
        const last = (keyframes: unknown) =>
            (keyframes as { transform: string[] }).transform.at(-1);

        expect(front.after).toHaveBeenCalledWith(back.element);
        expect(last(turning)).toContain('rotateY(0deg)');
        expect(last(leaving)).toContain('rotateY(180deg)');
        expect(options).toMatchObject({ duration: 320 });
        expect(animate.mock.calls[0][1]).toMatchObject({ duration: 320 });
    });

    it('does not turn without a back', () => {
        expect(start().front.animate).not.toHaveBeenCalled();
    });

    describe('away', () => {
        const TO_BOX = { x: 300, y: 20, width: 30, height: 60 } as DOMRect;

        /** 60 x 84 px. */
        function leave(delay?: number) {
            const fake = fakeCopy();
            const thing = Object.assign(fake.copy, {
                offsetWidth: 60,
                offsetHeight: 84,
            });

            return {
                ...fake,
                end: flyAway(
                    thing as unknown as HTMLElement,
                    FROM_BOX,
                    TO_BOX,
                    layer,
                    delay,
                ),
            };
        }

        it('goes from the middle of one place to the middle of the other, where it fits', () => {
            const { copy, animate } = leave(240);

            expect(copy.style).toMatchObject({
                position: 'fixed',
                left: '900px',
                top: '100px',
                pointerEvents: 'none',
            });
            expect(animate.mock.calls).toEqual([
                [
                    {
                        translate: ['0 0', '-615px -92px'],
                        scale: [1, 0.5],
                        opacity: [1, 1, 1, 0],
                    },
                    {
                        duration: 320,
                        easing: 'ease-in-out',
                        fill: 'forwards',
                        delay: 240,
                    },
                ],
            ]);
        });

        it('is not seen while it waits, and hidden from screen readers and the keyboard', () => {
            const { copy, child } = leave(240);

            expect(copy.style.opacity).toBe('0');
            expect(copy.setAttribute).toHaveBeenCalledWith(
                'aria-hidden',
                'true',
            );
            expect(copy.inert).toBe(true);
            expect([...child.left]).toEqual(['class']);
        });

        it('is taken away when it has come there, and when it is ended before that', () => {
            const { running } = leave();

            expect(laid).toHaveLength(1);
            (running[0] as unknown as { onfinish: () => void }).onfinish();
            expect(laid).toHaveLength(0);

            leave(240).end();
            expect(laid).toHaveLength(0);
        });

        it('never comes with reduced motion, nor in a hidden tab', () => {
            isReduced = true;
            leave().end();
            isReduced = false;
            tab.hidden = true;
            leave().end();

            expect(laid).toHaveLength(0);
        });
    });
});
