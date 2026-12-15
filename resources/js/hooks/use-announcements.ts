import { useState } from 'react';

export type Announcement = { id: number; text: string };

/** How many stay on the page. More than one, so that a quick second one does not cut off the first. */
const KEPT = 3;

/** What a screen reader should say, for the component Announcements. */
export function useAnnouncements() {
    const [announcements, setAnnouncements] = useState<Announcement[]>([]);

    function announce(text: string) {
        if (text === '') {
            return;
        }

        setAnnouncements((earlier) => [
            ...earlier.slice(1 - KEPT),
            { id: (earlier.at(-1)?.id ?? 0) + 1, text },
        ]);
    }

    return { announcements, announce };
}
