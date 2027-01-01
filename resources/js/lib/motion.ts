/** How long the fade is that replaces a turn with reduced motion, in milliseconds. */
const REDUCED_FADE = 120;

/** How long a die rolls before it lands, in milliseconds. At most 900. */
const ROLL_TIME = 800;

/** How far a thing rises above the table, and how high it falls from, in pixels. */
export const RAISED_BY = 18;

/** The same as a translate. */
export const RAISED = `0 -${RAISED_BY}px`;

/** How long after each other several things start, in milliseconds. */
const TURN_GAP = 60;

/**
 * How a copy travels. It stays where it comes until it is taken away, since WebKit can else begin the movement again in
 * the last picture, and the copy shows once more where it left.
 */
const FLIGHT = { easing: 'ease-in-out', fill: 'forwards' } as const;

/** How far a nudge goes up, in pixels. */
const NUDGED_BY = 6;

/** A thing on the table rises to where it now stands, from where it was. */
export function lift(element: Element, from: Keyframe): void {
    moveFrom(element, from, '--time-lift', 'ease-out');
}

/** A thing travels to where it now stands, from where it was. It can be told how long it takes, in milliseconds. */
export function move(
    element: Element,
    from: Keyframe,
    time?: number,
): Animation | null {
    return moveFrom(element, from, time ?? '--time-move', 'ease-in-out');
}

/**
 * A copy of a thing travels from a place on the screen to where the thing lies, over all of the layer and never cut off
 * by what scrolls, and is then taken away. The thing itself stays where it is. With a back the copy starts with that side
 * up and turns over on the way. From a place where it lay on its side, with its top to the left, a thing that stands
 * starts turned a quarter. The answer ends the flight at once. With reduced motion, and in a hidden tab, there is no
 * copy.
 */
export function fly(
    thing: HTMLElement,
    from: DOMRect,
    layer: Element,
    back: Element | null = null,
): () => void {
    if (hasNoCopies(layer)) {
        return () => {};
    }

    const { offsetWidth: width, offsetHeight: height } = thing;
    // A thing that is turned has a larger box, but with the same middle.
    const to = middle(thing.getBoundingClientRect());
    const start = middle(from);
    // The sides of a square can differ by a part of a pixel.
    const wasOnSide = from.width > from.height + 1 && width < height;
    const copy = thing.cloneNode(true) as HTMLElement;
    const front = back && copy.querySelector('[data-side]');

    front?.after(back!);
    makeCopy(copy, {
        left: `${to.x - width / 2}px`,
        top: `${to.y - height / 2}px`,
        width: `${width}px`,
        height: `${height}px`,
    });
    layer.append(copy);

    const end = () => copy.remove();

    copy.animate(
        [
            {
                translate: `${start.x - to.x}px ${start.y - to.y}px`,
                scale: (wasOnSide ? from.height : from.width) / width,
                rotate: wasOnSide ? '-90deg' : '0deg',
                offset: 0,
            },
        ],
        { ...FLIGHT, duration: milliseconds(copy, '--time-move') },
    ).onfinish = end;

    if (front && back) {
        // A frame around the whole card would stand still while its sides turn.
        Object.assign(copy.style, { outline: 'none', boxShadow: 'none' });
        turn(front, back);
    }

    return end;
}

/**
 * Something made for the flight, such as a copy of a card, travels from one place on the screen to another, where it is
 * made to fit, and is then taken away. With a delay in milliseconds it is not seen until it leaves, since the place it
 * leaves may already hold something new. The answer ends the flight at once. With reduced motion, and in a hidden tab,
 * it never comes.
 */
export function flyAway(
    copy: HTMLElement,
    from: DOMRect,
    to: DOMRect,
    layer: Element,
    delay = 0,
): () => void {
    if (hasNoCopies(layer)) {
        return () => {};
    }

    makeCopy(copy, { left: '0', top: '0', opacity: '0' });
    layer.append(copy);

    const { offsetWidth: width, offsetHeight: height } = copy;
    const start = middle(from);
    const goal = middle(to);
    const end = () => copy.remove();

    copy.style.left = `${start.x - width / 2}px`;
    copy.style.top = `${start.y - height / 2}px`;
    copy.animate(
        {
            translate: ['0 0', `${goal.x - start.x}px ${goal.y - start.y}px`],
            scale: [1, Math.min(1, to.width / width, to.height / height)],
            opacity: [1, 1, 1, 0],
        },
        {
            ...FLIGHT,
            duration: milliseconds(copy, '--time-move'),
            delay,
        },
    ).onfinish = end;

    return end;
}

/** A thing goes up a little and back, once. The answer ends it. */
export function nudge(element: Element): () => void {
    finishOld(element);

    if (isMotionReduced()) {
        return () => {};
    }

    const animation = element.animate(
        { translate: ['0 0', `0 -${NUDGED_BY}px`, '0 0'] },
        {
            duration: milliseconds(element, '--time-settle'),
            easing: 'ease-in-out',
        },
    );

    return () => animation.finish();
}

/**
 * A thing lands where it now stands, from where it was, with one small bounce. With a delay in milliseconds it waits where
 * it was. It can be told how long it takes, also in milliseconds. The answer lands it at once.
 */
export function settle(
    element: Element,
    from: Keyframe,
    delay = 0,
    time?: number,
): () => void {
    const animation = moveFrom(
        element,
        from,
        time ?? '--time-settle',
        token(element, '--ease-settle').trim(),
        delay,
    );

    return () => animation?.finish();
}

type TimeToken = '--time-move' | '--time-settle';

/** How long a thing moves, and how long it waits when its turn has come, for what came before it. */
export type InTurn = { moves: TimeToken; waits?: TimeToken };

/**
 * When each of several things starts, in milliseconds. They start one after another. Many come closer together, so that
 * everything has ended within one moment, of which something else can have `taken` the first part. The element has the
 * tokens.
 */
export function startsInTurn(
    element: Element,
    things: InTurn[],
    taken = 0,
): number[] {
    const moment = milliseconds(element, '--time-moment') - taken;
    const times = things.map(({ moves, waits }) => ({
        wait: waits === undefined ? 0 : milliseconds(element, waits),
        time: milliseconds(element, moves),
    }));
    const gap = Math.min(
        TURN_GAP,
        ...times
            .slice(1)
            .map(
                ({ wait, time }, index) => (moment - wait - time) / (index + 1),
            ),
    );

    return times.map(({ wait }, index) => index * gap + wait);
}

/**
 * Turns a card over around its vertical axis: one side comes as the other leaves. Both need a hidden backface.
 * The answer ends when the side that leaves can be taken away.
 */
export function turn(entering: Element, leaving: Element): Animation {
    finishOld(entering);
    finishOld(leaving);

    if (isMotionReduced()) {
        return leaving.animate(
            { opacity: [1, 0] },
            { duration: REDUCED_FADE, fill: 'forwards' },
        );
    }

    const options = {
        duration: milliseconds(entering, '--time-move'),
        easing: 'ease-in-out',
        fill: 'forwards',
    } as const;

    entering.animate(
        { transform: [rotated(-180), rotated(0)] },
        { ...options, fill: 'none' },
    );

    return leaving.animate({ transform: [rotated(0), rotated(180)] }, options);
}

/** Turns a die over and over until it stands as it now does. Null when it does not roll, with reduced motion. */
export function roll(
    element: Element,
    from: string,
    to: string,
): Animation | null {
    finishOld(element);

    return isMotionReduced()
        ? null
        : element.animate(
              { transform: [from, to] },
              {
                  duration: ROLL_TIME,
                  easing: 'cubic-bezier(0.2, 0.6, 0.35, 1)',
              },
          );
}

/**
 * Lamp light around one object, for one moment. The object is positioned and has its own corner, which the light
 * follows. An SVG, such as a Piece, cannot hold the light: give it to an element around it. With reduced motion there is
 * none, so it is never the only message. Where others lie close, the light can stay on the object. The answer ends it.
 */
export function glow(element: Element, staysOnIt = false): () => void {
    // It may have left the page before its moment came.
    if (!element.isConnected) {
        return () => {};
    }

    element.querySelector(':scope > [data-glow]')?.remove();

    if (isMotionReduced()) {
        return () => {};
    }

    const light = document.createElement('span');

    light.dataset.glow = '';
    // The lamp of the evening, also in the day, where the lamp is white and would not show.
    light.className = `pointer-events-none absolute inset-0 rounded-[inherit] ${
        staysOnIt
            ? // Its text stays as dark as it is.
              'mix-blend-multiply shadow-[inset_0_0_24px_rgb(var(--lamp-light))]'
            : 'shadow-[0_0_24px_rgb(var(--lamp-light))]'
    }`;
    element.append(light);

    const end = () => light.remove();

    light.animate(
        { opacity: [0, 1, 0] },
        {
            duration: milliseconds(element, '--time-moment'),
            easing: 'ease-in-out',
        },
    ).onfinish = end;

    return end;
}

/** Nobody sees a hidden tab, and its copies would lie there until it shows again. */
function hasNoCopies({ ownerDocument }: Element): boolean {
    return isMotionReduced() || ownerDocument.hidden;
}

/** It lies over everything, takes no press, and has nothing that names the thing it was taken from. */
function makeCopy(copy: HTMLElement, place: Record<string, string>) {
    for (const part of [copy, ...copy.querySelectorAll('*')]) {
        for (const name of part.getAttributeNames()) {
            if (name === 'id' || name.startsWith('data-')) {
                part.removeAttribute(name);
            }
        }
    }

    copy.setAttribute('aria-hidden', 'true');
    copy.inert = true;
    Object.assign(copy.style, {
        position: 'fixed',
        translate: 'none',
        zIndex: '40',
        pointerEvents: 'none',
        ...place,
    });
}

function moveFrom(
    element: Element,
    from: Keyframe,
    time: string | number,
    easing: string,
    delay = 0,
): Animation | null {
    finishOld(element);

    return isMotionReduced()
        ? null
        : element.animate([{ ...from, offset: 0 }], {
              duration:
                  typeof time === 'number' ? time : milliseconds(element, time),
              easing,
              ...(delay > 0 && { delay, fill: 'backwards' }),
          });
}

export function middle({ x, y, width, height }: DOMRect): {
    x: number;
    y: number;
} {
    return { x: x + width / 2, y: y + height / 2 };
}

/** A new action never waits for the old movement. */
function finishOld(element: Element): void {
    for (const animation of element.getAnimations()) {
        animation.finish();
    }
}

/** CSS cannot stop what script moves, so every movement asks for itself. */
export function isMotionReduced(): boolean {
    return matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function rotated(degrees: number): string {
    return `perspective(600px) rotateY(${degrees}deg)`;
}

function token(element: Element, name: string): string {
    return getComputedStyle(element).getPropertyValue(name);
}

/** How long a time token is. The build may write 700ms as .7s. */
export function milliseconds(element: Element, name: string): number {
    const time = token(element, name).trim();

    return parseFloat(time) * (time.endsWith('ms') ? 1 : 1000);
}
