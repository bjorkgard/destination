import { VisitErrorBanner } from '@/components/game/banner';
import { TextField } from '@/components/rooms/text-field';
import { TactileButton } from '@/components/table/tactile-button';
import { t } from '@/lib/i18n';
import { findRoomErrors, useFindRoom } from './use-find-room';

/** Goes to the room whose code a person types. */
export function FindRoomForm({ code }: { code?: string }) {
    const { field, fieldError, error, isBusy, handleSubmit } =
        useFindRoom(code);

    return (
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            <TextField
                {...field}
                label={t('Room code')}
                help={t(
                    '6 letters and digits. You get it from the person who made the room.',
                )}
                className="tracking-widest uppercase tabular-nums"
                error={fieldError ?? undefined}
            />
            {error !== null && (
                <VisitErrorBanner error={error} texts={findRoomErrors()} />
            )}
            <TactileButton type="submit" variant="white" isBusy={isBusy}>
                {isBusy ? t('Looking…') : t('Find room')}
            </TactileButton>
        </form>
    );
}
