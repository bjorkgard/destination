import { ShareLink } from '@/components/rooms/share-room';
import { show } from '@/routes/players';
import { t } from '@/lib/i18n';

/** The address of a profile, with å, ä and ö percent-encoded. With a slug it opens that game. */
export function profilePath(handle: string, slug?: string): string {
    return show.url(encodeURIComponent(handle), { query: { game: slug } });
}

/** What a public profile shows and what it never shows, before anything changes. */
export function VisibilityDetails() {
    return (
        <div className="flex flex-col gap-3 text-sm">
            <div>
                <p className="font-medium">
                    {t('Anyone with the link can see:')}
                </p>
                <ul className="list-disc ps-5">
                    <li>{t('your handle and avatar')}</li>
                    <li>
                        {t('the games you have played, with wins and points')}
                    </li>
                    <li>{t("each game's own details, such as a route map")}</li>
                    <li>{t('the games you play later, too')}</li>
                </ul>
            </div>
            <div>
                <p className="font-medium">{t('Nobody sees:')}</p>
                <ul className="list-disc ps-5">
                    <li>{t('your name and email')}</li>
                    <li>{t("your opponents' names")}</li>
                </ul>
            </div>
            <p>
                {t(
                    'Search engines do not show it. You can make it private again in settings.',
                )}
            </p>
        </div>
    );
}

/** Shares a profile. A game gives its slug, to open the profile on that game, and a text of its own. */
export function ShareProfile({
    handle,
    slug,
    text = t('See my game statistics.'),
    isOnSheet,
}: {
    handle: string;
    slug?: string;
    text?: string;
    isOnSheet?: boolean;
}) {
    return (
        <ShareLink
            path={profilePath(handle, slug)}
            text={text}
            isOnSheet={isOnSheet}
        />
    );
}
