import type { GameParts } from '@/types/profile';

// shortcut: every visitor to a profile downloads the part of every game, and one that throws while it loads or renders breaks the page for everyone. Split and isolate them before a second game ships a profile.tsx.
const parts = import.meta.glob<GameParts>('../../games/*/profile.tsx', {
    eager: true,
});

/** What the game adds to the profile. Nothing for a game without a profile.tsx. */
export function gameParts(slug: string): GameParts {
    return parts[`../../games/${slug}/profile.tsx`] ?? {};
}
