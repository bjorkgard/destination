/** Addresses only, as separate files, so that no drawing is in the script that every page loads. */
const files = import.meta.glob<string>(
    ['./avatars/*.svg', '../../games/*/avatars/*.svg'],
    { eager: true, query: '?url&no-inline', import: 'default' },
);

/** The address of an avatar's picture, found by its key. Null without an avatar and for one without a file. */
export function avatarArt(
    key: string | null,
    from: Record<string, string | undefined> = files,
): string | null {
    const [owner, name] = (key ?? '').split('/');
    const folder =
        owner === 'general' ? './avatars' : `../../games/${owner}/avatars`;

    return from[`${folder}/${name}.svg`] ?? null;
}
