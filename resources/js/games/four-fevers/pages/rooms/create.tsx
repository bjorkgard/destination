import { CardPage } from '@/components/rooms/card-page';
import { t } from '@/lib/i18n';
import { store } from '@/routes/four-fevers/rooms';
import { FindRoomForm } from '../../components/rooms/find-room-form';
import { GameTypeLinks } from '../../components/rooms/game-type-links';
import { NameForm } from '../../components/rooms/name-form';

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
        <CardPage title={t('New game')}>
            <GameTypeLinks current="friends" />
            <p>
                {t(
                    'You and your teammates win or lose together. 2 to 4 players, each in their own browser.',
                )}
            </p>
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
