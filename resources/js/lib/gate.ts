/**
 * Reloads the page when the shared password no longer lets requests through (401), so that the gate sends the person to
 * the password page and back to this address after it. It tells whether it did. A request is never sent again.
 */
export function reloadIfGated(
    status: number,
    reload: () => void = () => window.location.reload(),
): boolean {
    if (status !== 401) {
        return false;
    }

    reload();

    return true;
}
