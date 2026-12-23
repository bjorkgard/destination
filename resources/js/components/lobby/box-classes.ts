/** The look of a game's box, which the lobby and the landing page share. Its item has group/box, stays still and lets the box rise. */

/** The box, with one shadow for each height, faded into each other. */
export const BOX =
    'relative isolate rounded-box text-key before:pointer-events-none before:absolute before:inset-0 before:rounded-box before:shadow-raised';

/** Lets the box rise, when it can be opened. */
export const BOX_LIFT =
    'transition-transform duration-(--time-lift) ease-out group-hover/box:-translate-y-2 group-has-[a:focus-visible]/box:-translate-y-2 before:transition-opacity before:duration-(--time-lift) group-hover/box:before:opacity-0 group-has-[a:focus-visible]/box:before:opacity-0 after:pointer-events-none after:absolute after:inset-0 after:rounded-box after:opacity-0 after:shadow-held after:transition-opacity after:duration-(--time-lift) group-hover/box:after:opacity-100 group-has-[a:focus-visible]/box:after:opacity-100';

/** The card stock in the box. Not positioned, so that the link covers the sides of the box too. */
export const BOX_STOCK =
    'rounded-box border-t border-r-6 border-b-6 border-l border-t-white border-r-key/25 border-b-key/35 border-l-white bg-card-stock';

/** The link over all of the box, down to where the box stood, so that the pointer does not lose it. */
export const BOX_LINK =
    'outline-none after:absolute after:inset-0 after:z-1 after:rounded-box group-hover/box:after:-bottom-2 focus-visible:after:bottom-0 focus-visible:after:focus-table';
