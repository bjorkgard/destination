import { ShareLink } from '@/components/rooms/share-room';
import { show } from '@/routes/players';

/** The address of a profile, with å, ä and ö percent-encoded. */
export function profilePath(handle: string): string {
    return show.url(encodeURIComponent(handle));
}

/** What a public profile shows and what it never shows, before anything changes. */
export function VisibilityDetails() {
    return (
        <div className="flex flex-col gap-3 text-sm">
            <div>
                <p className="font-medium">Anyone with the link can see:</p>
                <ul className="list-disc ps-5">
                    <li>your handle and avatar</li>
                    <li>your route map</li>
                    <li>games, wins, points and trips</li>
                    <li>your records and points per game</li>
                </ul>
            </div>
            <div>
                <p className="font-medium">Nobody sees:</p>
                <ul className="list-disc ps-5">
                    <li>your name and email</li>
                    <li>your opponents' names</li>
                </ul>
            </div>
            <p>
                Search engines do not show it. You can make it private again in
                settings.
            </p>
        </div>
    );
}

export function ShareProfile({ handle }: { handle: string }) {
    return (
        <ShareLink path={profilePath(handle)} text="See my map of Göteborg." />
    );
}
