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

/** A thing on the table rises to where it now stands, from where it was. */
export function lift(element: Element, from: Keyframe): void {
    moveFrom(element, from, '--time-lift', 'ease-out');
}

/** A thing travels to where it now stands, from where it was. */
export function move(element: Element, from: Keyframe): Animation | null {
    return moveFrom(element, from, '--time-move', 'ease-in-out');
}

/**
 * A copy of a thing travels from a place on the screen to where the thing lies, over all of the layer and never cut off
 * by what scrolls, and is then taken away. The thing itself stays where it is. The answer ends the flight at once. With
 * reduced motion there is no copy.
 */
export function fly(
    thing: HTMLElement,
    from: DOMRect,
    layer: Element,
): () => void {
    if (isMotionReduced()) {
        return () => {};
    }

    const { offsetWidth: width, offsetHeight: height } = thing;
    // A thing that is turned has a larger box, but with the same middle.
    const to = middle(thing.getBoundingClientRect());
    const start = middle(from);
    const copy = thing.cloneNode(true) as HTMLElement;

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
        left: `${to.x - width / 2}px`,
        top: `${to.y - height / 2}px`,
        width: `${width}px`,
        height: `${height}px`,
        translate: 'none',
        zIndex: '40',
        pointerEvents: 'none',
    });
    layer.append(copy);

    const end = () => copy.remove();
    const animation = move(copy, {
        translate: `${start.x - to.x}px ${start.y - to.y}px`,
        scale: from.width / width,
        rotate: '0deg',
    });

    if (animation !== null) {
        animation.onfinish = end;
    }

    return end;
}

/** A thing lands where it now stands, from where it was, with one small bounce. With a delay in milliseconds it waits where it was. */
export function settle(element: Element, from: Keyframe, delay = 0): void {
    moveFrom(
        element,
        from,
        '--time-settle',
        token(element, '--ease-settle').trim(),
        delay,
    );
}

/** Several things settle one after another. Many come closer together, so that all have landed within one moment. */
export function settleInTurn(
    things: { element: Element; from: Keyframe }[],
): void {
    if (things.length === 0) {
        return;
    }

    const [{ element: first }] = things;
    const latestStart =
        milliseconds(first, '--time-moment') -
        milliseconds(first, '--time-settle');
    const gap = Math.min(TURN_GAP, latestStart / (things.length - 1));

    things.forEach(({ element, from }, index) => {
        settle(element, from, index * gap);
    });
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
 * none, so it is never the only message. Provisional until a real page uses it.
 */
export function glow(element: Element): void {
    // It may have left the page before its moment came.
    if (!element.isConnected) {
        return;
    }

    element.querySelector(':scope > [data-glow]')?.remove();

    if (isMotionReduced()) {
        return;
    }

    const light = document.createElement('span');

    light.dataset.glow = '';
    // The lamp of the evening, also in the day, where the lamp is white and would not show.
    light.className =
        'pointer-events-none absolute inset-0 rounded-[inherit] shadow-[0_0_24px_rgb(var(--lamp-light))]';
    element.append(light);

    light.animate(
        { opacity: [0, 1, 0] },
        {
            duration: milliseconds(element, '--time-moment'),
            easing: 'ease-in-out',
        },
    ).onfinish = () => light.remove();
}

function moveFrom(
    element: Element,
    from: Keyframe,
    time: string,
    easing: string,
    delay = 0,
): Animation | null {
    finishOld(element);

    return isMotionReduced()
        ? null
        : element.animate([{ ...from, offset: 0 }], {
              duration: milliseconds(element, time),
              easing,
              ...(delay > 0 && { delay, fill: 'backwards' }),
          });
}

function middle({ x, y, width, height }: DOMRect): { x: number; y: number } {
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

/** The build may write 700ms as .7s. */
function milliseconds(element: Element, name: string): number {
    const time = token(element, name).trim();

    return parseFloat(time) * (time.endsWith('ms') ? 1 : 1000);
}
