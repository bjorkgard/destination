import { useState } from 'react';
import type { FormEvent } from 'react';
import { VisitErrorBanner } from '@/components/game/banner';
import { GameButton } from '@/components/game/controls';
import { focusPageHeading } from '@/components/rooms/page-heading';
import { TextField } from '@/components/rooms/text-field';
import { useVisit } from '@/hooks/use-visit';
import { cleanCode, codeError } from '@/games/destination-goteborg/lib/room';
import { show } from '@/routes/destination-goteborg/rooms';
import { t } from '@/lib/i18n';

const FIELD_ID = 'room-code';

const errors = () => ({
    offline: t('No connection. Try again.'),
    server: t('Something went wrong. Try again.'),
    limited: t('Too many wrong codes. Wait a minute and try again.'),
});

export function FindRoomForm({ code = '' }: { code?: string }) {
    const [input, setInput] = useState(code);
    const [inputError, setInputError] = useState<string | null>(null);
    const { visit, pending, error } = useVisit();
    const isBusy = pending !== null;

    function handleSubmit(event: FormEvent) {
        event.preventDefault();

        const wanted = cleanCode(input);
        const nextError = codeError(wanted);

        setInputError(nextError);

        if (nextError !== null) {
            // Also when the same error is there already.
            document.getElementById(FIELD_ID)?.focus();
        } else {
            // The page stays the same when no room has this code either.
            visit('find', show(wanted), { onSuccess: focusPageHeading });
        }
    }

    return (
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            <TextField
                id={FIELD_ID}
                name="code"
                label={t('Room code')}
                help={t(
                    '6 letters and digits. You get it from the person who made the room.',
                )}
                value={input}
                onChange={(event) => setInput(event.target.value)}
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                className="tracking-widest uppercase tabular-nums"
                error={inputError ?? undefined}
            />
            {error !== null && (
                <VisitErrorBanner error={error} texts={errors()} />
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
