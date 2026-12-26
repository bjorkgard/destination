import { useEffect, useEffectEvent, useRef, useState } from 'react';
import type { RefObject } from 'react';
import { flushSync } from 'react-dom';
import { cn } from '@/lib/utils';
import type { LandingScene } from './hero';
import { STILL_QUERIES } from './layer-gates';
import {
    createSlowWatch,
    fileAddress,
    leanOf,
    lightOf,
    riseOf,
    scaleOf,
    sizeNameOf,
    tramArea,
} from './layer-rules';
import type { Layer, LayerFile } from './layer-rules';

/** Loaded one by one, so that a visitor gets only the file of the game that is shown. */
const layerFiles = import.meta.glob<LayerFile>(
    '../../../games/*/landing/layer.json',
    { import: 'default' },
);

/** Get the loader of a game's layer.json, which a game without a layer does not have. */
export const layerFileOf = (slug: string) =>
    layerFiles[`../../../games/${slug}/landing/layer.json`];

/** How long the window must have kept its size before the layer comes back, in ms. */
const PAUSE = 200;

type Laid = {
    layer: Layer;
    sizeName: string;
    /** Across and down. */
    scale: [number, number];
    /** Held while they show, so that the browser keeps them decoded. */
    files: HTMLImageElement[];
};

/**
 * The table of the still in pieces, laid over it exactly where they were: the cards lift under the pointer, the trams
 * roll when they are pressed and the light leans towards the pointer. Only for the eye, and nothing until every file is
 * there. Whatever goes wrong, the still lies under it.
 */
export function MovingLayer({
    still,
    scene,
}: {
    still: RefObject<HTMLImageElement | null>;
    scene: LandingScene;
}) {
    const [laid, setLaid] = useState<Laid | null>(null);
    const [isGone, setIsGone] = useState(false);
    const loadLayer = useEffectEvent(() => layerOf(scene));

    useEffect(() => {
        const image = still.current;

        if (image === null || isGone) {
            return;
        }

        const queries = STILL_QUERIES.map((query) => matchMedia(query));
        const drawnWidth = () => image.getBoundingClientRect().width;
        let width = drawnWidth();
        let round = 0;
        let timer = 0;

        const mustBeStill = () => queries.some(({ matches }) => matches);

        const lay = async () => {
            if (mustBeStill()) {
                setIsGone(true);

                return;
            }

            const mine = ++round;

            try {
                const layer = await loadLayer();
                const sizeName = sizeNameOf(layer, image);

                // A still that is about to change tells it with its load event.
                if (mine !== round || sizeName === null) {
                    return;
                }

                const files = await decodedFiles(layer, sizeName);

                if (mine === round) {
                    const scale = scaleOf(
                        edgesOnPage(image),
                        layer.sizes[sizeName].size,
                        devicePixelRatio,
                    );
                    setLaid({ layer, sizeName, scale, files });
                }
            } catch {
                if (mine === round) {
                    setIsGone(true);
                }
            }
        };

        // In the same frame as the change, so that no piece is ever seen beside its place.
        const layAgain = () => {
            round++;
            window.clearTimeout(timer);
            flushSync(() => setLaid(null));
            timer = window.setTimeout(() => void lay(), PAUSE);
        };

        const leaveWhenStill = () => {
            if (mustBeStill()) {
                flushSync(() => setIsGone(true));
            }
        };

        const observer = new ResizeObserver(() => {
            if (drawnWidth() !== width) {
                width = drawnWidth();
                layAgain();
            }
        });

        observer.observe(image);
        image.addEventListener('load', layAgain);
        queries.forEach((query) =>
            query.addEventListener('change', leaveWhenStill),
        );
        void lay();

        return () => {
            round++;
            window.clearTimeout(timer);
            observer.disconnect();
            image.removeEventListener('load', layAgain);
            queries.forEach((query) =>
                query.removeEventListener('change', leaveWhenStill),
            );
        };
    }, [still, isGone]);

    return (
        laid !== null &&
        !isGone && (
            <Pieces
                layer={laid.layer}
                sizeName={laid.sizeName}
                scale={laid.scale}
                onSlow={() => setIsGone(true)}
            />
        )
    );
}

/** Where an element lies on the page, however far it is scrolled. */
function edgesOnPage(element: Element) {
    const { left, top, right, bottom } = element.getBoundingClientRect();

    return {
        left: left + scrollX,
        top: top + scrollY,
        right: right + scrollX,
        bottom: bottom + scrollY,
    };
}

/** The pieces of the game's table. A game without them throws. */
async function layerOf({ slug, places }: LandingScene): Promise<Layer> {
    const file = await layerFileOf(slug)();

    return { slug, places, ...file };
}

/** Every file of a size, loaded and ready to be drawn. One that is missing throws. */
function decodedFiles(
    layer: Layer,
    sizeName: string,
): Promise<HTMLImageElement[]> {
    return Promise.all(
        Object.keys(layer.sizes[sizeName].pieces).map(async (piece) => {
            const file = new Image();
            file.src = fileAddress(layer, sizeName, piece);
            await file.decode();

            return file;
        }),
    );
}

/**
 * Drawn in pixels of the files and scaled as one, so that no piece is rounded differently from the others. The pieces let
 * the pointer through, so that it meets the whole still. What answers lies in a box of its own over the column of the
 * words (z-1) and under the words (z-2 in classes.json). Paper gets the still, which fits its width.
 */
function Pieces({
    layer,
    sizeName,
    scale,
    onSlow,
}: Omit<Laid, 'files'> & { onSlow: () => void }) {
    const box = useRef<HTMLDivElement>(null);
    const light = useRef<HTMLDivElement>(null);
    const [moved, setMoved] = useState<Record<string, boolean>>({});
    const {
        size: [width, height],
        pieces,
    } = layer.sizes[sizeName];
    const { edges, mask, reach, background } = lightOf(layer, sizeName);

    useLean(box, light, layer, sizeName);
    useSlowWatch(box, onSlow);

    const move = (name: string, isMoved: boolean) =>
        setMoved((others) => ({ ...others, [name]: isMoved }));

    const boxClass =
        'pointer-events-none absolute top-0 left-0 origin-top-left *:absolute print:hidden';
    const boxStyle = { width, height, transform: `scale(${scale.join(', ')})` };

    return (
        <>
            <div
                ref={box}
                className={cn(boxClass, 'isolate select-none')}
                style={boxStyle}
            >
                {Object.entries(pieces).map(
                    ([name, { outline, roll, ...piece }]) => (
                        <img
                            key={name}
                            alt=""
                            src={fileAddress(layer, sizeName, name)}
                            decoding="sync"
                            width={piece.width}
                            height={piece.height}
                            className={cn(
                                'max-w-none',
                                // The easing of CSS, which starts softer than the one of Tailwind.
                                outline && [
                                    'transition-transform ease-[ease-out]',
                                    roll
                                        ? 'duration-(--time-move)'
                                        : 'duration-(--time-lift)',
                                ],
                            )}
                            style={{
                                left: piece.left,
                                top: piece.top,
                                transform: !moved[name]
                                    ? undefined
                                    : roll
                                      ? `translate(${roll[0]}px, ${roll[1]}px)`
                                      : `translateY(${-riseOf(layer, sizeName)}px)`,
                            }}
                        />
                    ),
                )}
                <div
                    className="overflow-hidden mix-blend-soft-light"
                    style={{
                        inset: edges.map((edge) => `${edge}px`).join(' '),
                        maskImage: mask,
                    }}
                >
                    <div
                        ref={light}
                        className="absolute inset-y-0 opacity-0 transition-[transform,opacity] duration-(--time-light) ease-[ease-out]"
                        style={{ left: -reach, right: -reach, background }}
                    />
                </div>
            </div>
            <div className={cn(boxClass, 'z-1')} style={boxStyle}>
                {/* What answers is the object at rest, which stays while the piece moves, so that nothing flickers. Without select-none, a selection of the words turns round over it. */}
                {Object.entries(pieces).map(
                    ([name, { outline, roll }]) =>
                        outline &&
                        (roll ? (
                            <div
                                key={name}
                                className="pointer-events-auto cursor-pointer touch-manipulation select-none [-webkit-tap-highlight-color:transparent]"
                                style={tramArea(outline, scale)}
                                onClick={() => move(name, !moved[name])}
                            />
                        ) : (
                            <div
                                key={name}
                                className="pointer-events-auto inset-0 select-none"
                                style={{
                                    clipPath: `polygon(${outline.map(([x, y]) => `${x}px ${y}px`).join(', ')})`,
                                }}
                                onPointerEnter={({ pointerType }) =>
                                    move(name, pointerType !== 'touch')
                                }
                                onPointerLeave={() => move(name, false)}
                            />
                        )),
                )}
            </div>
        </>
    );
}

/** Leans the light towards a pointer that hovers over the hero, also over its words. A finger leaves it out. */
function useLean(
    box: RefObject<HTMLDivElement | null>,
    light: RefObject<HTMLDivElement | null>,
    layer: Layer,
    sizeName: string,
) {
    useEffect(() => {
        const hero = box.current?.closest<HTMLElement>('.landing-hero');

        const lean = (amount: number) => {
            if (light.current !== null) {
                const { reach } = lightOf(layer, sizeName);
                light.current.style.transform = `translateX(${amount * reach}px)`;
                light.current.style.opacity = String(Math.abs(amount));
            }
        };

        const follow = ({ pointerType, clientX }: PointerEvent) => {
            if (pointerType !== 'touch' && box.current !== null) {
                const { left, width } = box.current.getBoundingClientRect();
                const {
                    size: [own],
                    pool: [middle],
                } = layer.sizes[sizeName];

                lean(leanOf(((clientX - left) / width) * own, middle, own));
            }
        };

        const rest = () => lean(0);

        hero?.addEventListener('pointermove', follow);
        hero?.addEventListener('pointerleave', rest);

        return () => {
            hero?.removeEventListener('pointermove', follow);
            hero?.removeEventListener('pointerleave', rest);
        };
    }, [box, light, layer, sizeName]);
}

/** Counts frames from the start of a movement until nothing moves, and tells when the device is too slow for them. */
function useSlowWatch(
    box: RefObject<HTMLDivElement | null>,
    onSlow: () => void,
) {
    const giveUp = useEffectEvent(onSlow);

    useEffect(() => {
        const element = box.current;
        const isTooSlow = createSlowWatch();
        let request = 0;
        let start = 0;
        let frames = 0;

        const count = (now: number) => {
            if (element?.getAnimations({ subtree: true }).length) {
                frames++;
                request = requestAnimationFrame(count);

                return;
            }

            request = 0;

            if (isTooSlow(frames, now - start)) {
                giveUp();
            }
        };

        const begin = () => {
            if (request === 0) {
                frames = 0;
                request = requestAnimationFrame((now) => {
                    start = now;
                    count(now);
                });
            }
        };

        // A hidden tab draws nothing on purpose, so that movement says nothing.
        const forget = () => {
            cancelAnimationFrame(request);
            request = 0;
        };

        element?.addEventListener('transitionrun', begin);
        document.addEventListener('visibilitychange', forget);

        return () => {
            element?.removeEventListener('transitionrun', begin);
            document.removeEventListener('visibilitychange', forget);
            cancelAnimationFrame(request);
        };
    }, [box]);
}
