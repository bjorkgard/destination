/** The letter that stands in for an avatar until it is drawn. */
export function initialOf(handle: string): string {
    return handle.trim().charAt(0).toUpperCase() || '?';
}
