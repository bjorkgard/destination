import { ShareLink } from '@/components/rooms/share-room';
import { show } from '@/routes/players';
import { t } from '@/lib/i18n';

/** The address of a profile, with å, ä and ö percent-encoded. */
export function profilePath(handle: string): string {
    return show.url(encodeURIComponent(handle));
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
                    <li>{t('your route map')}</li>
                    <li>{t('games, wins, points and trips')}</li>
                    <li>{t('your records and points per game')}</li>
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

export function ShareProfile({ handle }: { handle: string }) {
    return (
        <ShareLink
            path={profilePath(handle)}
            text={t('See my map of Göteborg.')}
        />
    );
}
