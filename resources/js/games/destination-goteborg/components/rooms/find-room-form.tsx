import { VisitErrorBanner } from '@/components/game/banner';
import { GameButton } from '@/components/game/controls';
import { TextField } from '@/components/rooms/text-field';
import {
    findRoomErrors,
    useFindRoom,
} from '@/games/destination-goteborg/components/rooms/use-find-room';
import { t } from '@/lib/i18n';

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
            <GameButton
                type="submit"
                variant="outline"
                isBusy={isBusy}
                className="w-full"
            >
                {isBusy ? t('Looking…') : t('Find room')}
            </GameButton>
        </form>
    );
}
