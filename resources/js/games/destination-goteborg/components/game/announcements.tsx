import type { Announcement } from '@/hooks/use-announcements';

/**
 * Read by screen readers only. Each new line is read once, after the ones before it. An open dialog hides everything
 * from them but what has aria-live.
 */
export function Announcements({
    announcements,
}: {
    announcements: Announcement[];
}) {
    return (
        <div
            role="status"
            aria-live="polite"
            aria-atomic={false}
            className="sr-only"
        >
            {announcements.map(({ id, text }) => (
                <p key={id}>{text}</p>
            ))}
        </div>
    );
}
