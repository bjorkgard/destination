import type { GameParts, ProfileProps } from '@/types/profile';

/** Loaded one by one, so that a reader gets only the files of the games that are shown. */
const parts = import.meta.glob<GameParts>('../../games/*/profile.tsx');

/** How long the page waits for a part, in ms. */
const LIMIT = 5000;

/** One answer per game until the page is loaded anew, so that a late part never makes the page jump. */
const answers = new Map<string, GameParts | null>();
const waits = new Map<string, Promise<void>>();

/** Fetch what the games add to the profile. Never throws: a part that fails or is late is left out. */
export async function loadGameParts(
    slugs: string[],
    files = parts,
): Promise<void> {
    await Promise.all(
        slugs.map((slug) => {
            const wait = waits.get(slug) ?? keepAnswer(slug, files);

            waits.set(slug, wait);

            return wait;
        }),
    );
}

async function keepAnswer(slug: string, files: typeof parts): Promise<void> {
    const load = files[`../../games/${slug}/profile.tsx`];

    answers.set(slug, load === undefined ? {} : await answerOf(slug, load));
}

async function answerOf(
    slug: string,
    load: () => Promise<GameParts>,
): Promise<GameParts | null> {
    let timer: ReturnType<typeof setTimeout> | undefined;

    try {
        return await Promise.race([
            load(),
            new Promise<null>((resolve) => {
                timer = setTimeout(resolve, LIMIT, null);
            }),
        ]);
    } catch (error) {
        console.warn(`The profile part of ${slug} failed to load`, error);

        return null;
    } finally {
        clearTimeout(timer);
    }
}

/** What the game adds to the profile: nothing for a game without a profile.tsx, null when it could not be fetched or was never asked for. */
export function gameParts(slug: string): GameParts | null {
    return answers.get(slug) ?? null;
}

/** The games whose parts the profile draws: the one shown alone, or all of them for their lids. */
export function shownSlugs({
    games,
    selected,
}: Pick<ProfileProps, 'games' | 'selected'>): string[] {
    return selected === null ? games.map(({ slug }) => slug) : [selected.slug];
}
