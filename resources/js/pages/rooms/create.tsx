import { CardPage } from '@/components/rooms/card-page';
import { FindRoomForm } from '@/components/rooms/find-room-form';
import { GameTypeLinks } from '@/components/rooms/game-type-links';
import { NameForm } from '@/components/rooms/name-form';
import { store } from '@/routes/rooms';

const CREATE_ERRORS = {
    offline: 'No connection. The room was not created. Try again.',
    server: 'Something went wrong. The room was not created. Try again.',
    limited: 'You have created many rooms. Wait an hour and try again.',
    unconfirmed:
        'No connection. We could not confirm that the room was created. Try again.',
};

export default function CreateRoom({
    suggestedName,
}: {
    suggestedName: string;
}) {
    return (
        <CardPage title="New game">
            <GameTypeLinks current="friends" />
            <p>
                Claim routes across Göteborg and connect the stations on your
                trips. 2 to 5 players, each in their own browser.
            </p>
            <section className="flex flex-col gap-4">
                <h2 className="text-base/5.5 font-semibold">Create a room</h2>
                <NameForm
                    route={store()}
                    suggestedName={suggestedName}
                    label="Create room"
                    busyLabel="Creating…"
                    errorTexts={CREATE_ERRORS}
                />
            </section>
            <section className="flex flex-col gap-4 border-t border-border pt-6">
                <h2 className="text-base/5.5 font-semibold">Join a room</h2>
                <FindRoomForm />
            </section>
        </CardPage>
    );
}
