import type { LandingScene } from './hero';

type Point = [number, number];
type Edge = 'left' | 'top' | 'right' | 'bottom';

/** A piece of the picture, in pixels of its size. */
type Piece = {
    left: number;
    top: number;
    width: number;
    height: number;
    /** Only what answers has one: the object at rest. */
    outline?: Point[];
    /** Only what rolls when it is pressed has one: how far. */
    roll?: Point;
};

/** One size of one still: the files that were cut for it, in the order they are laid. */
type LayerSize = {
    size: Point;
    /** The middle of the pool of light. */
    pool: Point;
    pieces: Record<string, Piece>;
};

/** What a game's layer.json holds. */
export type LayerFile = {
    version: string;
    /** The piece whose outline tells how large the objects are drawn in each size. */
    measure: string;
    sizes: Record<string, LayerSize>;
};

/** The pieces of one game with the scene they belong to, kept together so that two games are never mixed. */
export type Layer = Pick<LandingScene, 'slug' | 'places'> & LayerFile;

// In pixels of the still that is 1280 wide. The other sizes take as much for the size of their objects.
const CARD_RISE = 18;
const LIGHT_REACH = 51;
const LIGHT_RADII: Point = [430, 300];

/** The size of the pieces that fit the still as it is drawn now, such as wide-1280. Null while none does, and for a WebP. */
export function sizeNameOf(
    { sizes }: Layer,
    {
        complete,
        naturalWidth,
        currentSrc,
    }: Pick<HTMLImageElement, 'complete' | 'naturalWidth' | 'currentSrc'>,
): string | null {
    const name = /\/table-(\w+-\d+)\.avif/.exec(currentSrc)?.[1];

    return complete && naturalWidth > 0 && name !== undefined && name in sizes
        ? name
        : null;
}

/** The address has the version, so that no cache mixes former pieces with new ones. */
export function fileAddress(
    { slug, version }: Layer,
    sizeName: string,
    piece: string,
): string {
    return `/landing/${slug}/layer/${sizeName}-${piece}.avif?v=${version}`;
}

/**
 * How much the pieces are scaled across and down to cover the still. A browser draws a picture on whole pixels of the
 * screen, so its edges are rounded here in the same way, or the pieces would lie up to half a pixel off.
 */
export function scaleOf(
    { left, top, right, bottom }: Record<Edge, number>,
    [width, height]: Point,
    pixelRatio: number,
): Point {
    const onScreen = (from: number, to: number) =>
        (Math.round(to * pixelRatio) - Math.round(from * pixelRatio)) /
        pixelRatio;

    return [onScreen(left, right) / width, onScreen(top, bottom) / height];
}

/** The smallest rectangle round an outline. */
function boundsOf(outline: Point[]) {
    const [xs, ys] = [0, 1].map((axis) => outline.map((point) => point[axis]));
    const [left, top] = [Math.min(...xs), Math.min(...ys)];

    return {
        left,
        top,
        width: Math.max(...xs) - left,
        height: Math.max(...ys) - top,
    };
}

/** How large the objects are drawn, seen beside the still that is 1280 wide. */
function objectScaleOf({ sizes, measure }: Layer, sizeName: string): number {
    const [own, first] = [sizeName, 'wide-1280'].map(
        (name) => boundsOf(sizes[name].pieces[measure].outline!).width,
    );

    return own / first;
}

/** How far a card rises. */
export function riseOf(layer: Layer, sizeName: string): number {
    return Math.round(CARD_RISE * objectScaleOf(layer, sizeName));
}

/** Where a tram answers: over all of it, and at least 44 px on the screen at the scale. */
export function tramArea(outline: Point[], [across, down]: Point) {
    const bounds = boundsOf(outline);
    const width = Math.max(bounds.width, 44 / across);
    const height = Math.max(bounds.height, 44 / down);

    return {
        left: bounds.left - (width - bounds.width) / 2,
        top: bounds.top - (height - bounds.height) / 2,
        width,
        height,
    };
}

/** The light that leans: a warm pool over the lamp's own, in a box that begins where the text zone of the still ends. */
export function lightOf(layer: Layer, sizeName: string) {
    const {
        size: [width, height],
        pool: [x, y],
    } = layer.sizes[sizeName];
    const isWide = sizeName.startsWith('wide');
    const left = isWide ? layer.places['--wide-text-right'] * width : 0;
    const objectScale = objectScaleOf(layer, sizeName);
    const reach = Math.round(LIGHT_REACH * objectScale);
    const [across, down] = LIGHT_RADII.map((radius) => radius * objectScale);
    const warm = 'rgb(255 226 178 /';

    return {
        /** How far the box stays from the top, right, bottom and left of the picture. */
        edges: [
            0,
            0,
            isWide ? 0 : (1 - layer.places['--tall-text-top']) * height,
            left,
        ],
        mask: `linear-gradient(to ${isWide ? 'right' : 'top'}, transparent, #000 40%)`,
        reach,
        background: `radial-gradient(ellipse ${across}px ${down}px at ${x - left + reach}px ${y}px, ${warm} 0.34), ${warm} 0.25) 30%, ${warm} 0.09) 65%, transparent)`,
    };
}

/** Which way the light leans: -1 for a pointer at the left edge, 0 in the middle of the pool and 1 at the right edge. */
export function leanOf(across: number, middle: number, width: number): number {
    const share =
        (across - middle) / (across < middle ? middle : width - middle);

    return Math.max(-1, Math.min(1, share));
}

const SLOW_FPS = 30;
const SLOW_MOVEMENTS = 3;

/**
 * Counts slow movements. Call it after each with the frames that were drawn in how many ms; true once the layer should
 * give up. The first movement is not counted, since the browser prepares its pictures in it.
 */
export function createSlowWatch(): (frames: number, passed: number) => boolean {
    let isFirst = true;
    let slow = 0;

    return (frames, passed) => {
        if (passed > 0) {
            // Rounded, since a screen that draws exactly 30 is measured as a little less.
            const isSlow = Math.round((frames * 1000) / passed) < SLOW_FPS;

            slow = isSlow && !isFirst ? slow + 1 : 0;
            isFirst = false;
        }

        return slow >= SLOW_MOVEMENTS;
    };
}
