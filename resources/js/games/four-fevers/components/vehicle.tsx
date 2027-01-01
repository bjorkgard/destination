import { EIGHTH } from '../lib/trips';
import type { Vehicle } from '../lib/trips';

/** Each from above and heading right, in a box of 40 round its own middle. */
const SHAPES: Record<Vehicle, string> = {
    plane: 'M19 0C19 -3 15 -3.5 11 -3.5H5L-4 -19H-9L-5 -3.5H-12L-16 -9H-19L-17 0L-19 9H-16L-12 3.5H-5L-9 19H-4L5 3.5H11C15 3.5 19 3 19 0Z',
    boat: 'M19 0C14 -7 7 -9 0 -9H-15Q-19 -9 -19 -5V5Q-19 9 -15 9H0C7 9 14 7 19 0Z',
    // The body with its tail, and the cross of the rotor.
    helicopter:
        'M12 0C12 -4.5 8 -6.5 3 -6.5C-1 -6.5 -4 -4.5 -5 -1.5H-17V-5H-20V5H-17V1.5H-5C-4 4.5 -1 6.5 3 6.5C8 6.5 12 4.5 12 0ZM-10 -15L-12 -13L16 15L18 13ZM-12 13L16 -15L18 -13L-10 15Z',
};

/** The flat vehicle that stands in for the 3D one, turned like the picture with this number. */
export function FlatVehicle({
    vehicle,
    heading,
    size,
}: {
    vehicle: Vehicle;
    heading: number;
    /** Pixels for each unit of its box. */
    size: number;
}) {
    return (
        <path
            data-flat={vehicle}
            d={SHAPES[vehicle]}
            transform={`rotate(${heading * EIGHTH}) scale(${size})`}
            strokeWidth={2.5}
            strokeLinejoin="round"
            className="fill-white stroke-(--color-print) [paint-order:stroke]"
        />
    );
}
