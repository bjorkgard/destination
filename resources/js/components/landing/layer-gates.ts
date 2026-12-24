import { motionAllowed, readMotionGates } from '@/lib/city/gates';

type LayerGates = Parameters<typeof motionAllowed>[0] & {
    forcedColors: boolean;
};

/** When one of these begins to match, the layer goes at once. */
export const STILL_QUERIES = [
    '(prefers-reduced-motion: reduce)',
    '(forced-colors: active)',
];

/** Whether the moving layer may load. It needs no WebGL, so none is asked for. */
export function layerAllowed({ forcedColors, ...others }: LayerGates): boolean {
    return !forcedColors && motionAllowed(others);
}

export function readLayerGates(): LayerGates {
    return {
        ...readMotionGates(),
        forcedColors: matchMedia('(forced-colors: active)').matches,
    };
}
