/** The letter that stands in for an avatar without a picture. */
export function initialOf(handle: string): string {
    return handle.trim().charAt(0).toUpperCase() || '?';
}
