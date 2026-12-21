import type { CSSProperties } from 'react';
import { DOWN_TIME } from './lamp';

/** "Selected" or "last move" on any surface: key, then white, tight against the object. In forced colours the white line takes the colour of the system. */
export const MARK = 'ring-2 ring-key outline-2 outline-offset-2 outline-white';

/** How the shade on one object comes and goes. */
export const SHADE_FADE =
    'transition-opacity duration-(--shade-time) ease-in-out';

/** The shade comes with the lamp, and lifts slower. */
export function shadeTime(isShaded: boolean): CSSProperties {
    return {
        '--shade-time': isShaded ? `${DOWN_TIME}ms` : 'var(--time-light)',
    } as CSSProperties;
}
