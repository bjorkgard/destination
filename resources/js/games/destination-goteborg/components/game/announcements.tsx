import type { Announcement } from '@/hooks/use-announcements';

/** Read by screen readers only. Each new line is read once, after the ones before it. */
export function Announcements({
    announcements,
}: {
    announcements: Announcement[];
}) {
    return (
        <div role="status" aria-atomic={false} className="sr-only">
            {announcements.map(({ id, text }) => (
                <p key={id}>{text}</p>
            ))}
        </div>
    );
}
