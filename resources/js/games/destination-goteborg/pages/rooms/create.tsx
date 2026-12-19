import {
    GuideOffer,
    HowToPlayLink,
} from '@/games/destination-goteborg/components/game/guide-links';
import { CardPage } from '@/components/rooms/card-page';
import { FindRoomForm } from '@/games/destination-goteborg/components/rooms/find-room-form';
import { GameTypeLinks } from '@/games/destination-goteborg/components/rooms/game-type-links';
import { NameForm } from '@/games/destination-goteborg/components/rooms/name-form';
import { store } from '@/routes/destination-goteborg/rooms';
import { t } from '@/lib/i18n';

const createErrors = () => ({
    offline: t('No connection. The room was not created. Try again.'),
    server: t('Something went wrong. The room was not created. Try again.'),
    limited: t('You have created many rooms. Wait an hour and try again.'),
    unconfirmed: t(
        'No connection. We could not confirm that the room was created. Try again.',
    ),
});

export default function CreateRoom({
    suggestedName,
}: {
    suggestedName: string;
}) {
    return (
        <CardPage title={t('New game')} banner={<GuideOffer />}>
            <GameTypeLinks current="friends" />
            <div className="flex flex-col gap-2">
                <p>
                    {t(
                        'Claim routes across Göteborg and connect the stations on your trips. 2 to 5 players, each in their own browser.',
                    )}
                </p>
                <HowToPlayLink />
            </div>
            <section className="flex flex-col gap-4">
                <h2 className="text-base/5.5 font-semibold">
                    {t('Create a room')}
                </h2>
                <NameForm
                    route={store()}
                    suggestedName={suggestedName}
                    label={t('Create room')}
                    busyLabel={t('Creating…')}
                    errorTexts={createErrors()}
                />
            </section>
            <section className="flex flex-col gap-4 border-t border-border pt-6">
                <h2 className="text-base/5.5 font-semibold">
                    {t('Join a room')}
                </h2>
                <FindRoomForm />
            </section>
        </CardPage>
    );
}
