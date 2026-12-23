/** Addresses only, so that no code of a game loads with the lobby. */
const files = import.meta.glob<string>(
    '../../games/*/lid-{448,896}.{avif,webp}',
    { eager: true, query: '?url', import: 'default' },
);

/** A game's lid picture, as a srcset for each format. Null for a game without all four files. */
export function lidFiles(
    slug: string,
    from: Record<string, string | undefined> = files,
): { avif: string; webp: string; fallback: string } | null {
    const at = (name: string) => from[`../../games/${slug}/lid-${name}`];
    const avif = at('448.avif');
    const largeAvif = at('896.avif');
    const webp = at('448.webp');
    const largeWebp = at('896.webp');

    if (!avif || !largeAvif || !webp || !largeWebp) {
        return null;
    }

    return {
        avif: `${avif} 448w, ${largeAvif} 896w`,
        webp: `${webp} 448w, ${largeWebp} 896w`,
        fallback: webp,
    };
}
