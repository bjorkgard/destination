import { useState } from 'react';
import type { FormEvent } from 'react';
import { VisitErrorBanner } from '@/components/game/banner';
import { focusPageHeading } from '@/components/rooms/page-heading';
import { TextField } from '@/components/rooms/text-field';
import { TactileButton } from '@/components/table/tactile-button';
import { useVisit } from '@/hooks/use-visit';
import { t } from '@/lib/i18n';
import { show } from '@/routes/four-fevers/rooms';
import { cleanCode, codeError } from '../../lib/room';

const FIELD_ID = 'room-code';

const findErrors = () => ({
    offline: t('No connection. Try again.'),
    server: t('Something went wrong. Try again.'),
    limited: t('Too many wrong codes. Wait a minute and try again.'),
});

/** Goes to the room whose code a person types. */
export function FindRoomForm({ code = '' }: { code?: string }) {
    const [input, setInput] = useState(code);
    const [fieldError, setFieldError] = useState<string | null>(null);
    const { visit, pending, error } = useVisit();
    const isBusy = pending !== null;

    function handleSubmit(event: FormEvent) {
        event.preventDefault();

        const wanted = cleanCode(input);
        const nextError = codeError(wanted);

        setFieldError(nextError);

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
                error={fieldError ?? undefined}
            />
            {error !== null && (
                <VisitErrorBanner error={error} texts={findErrors()} />
            )}
            <TactileButton type="submit" variant="white" isBusy={isBusy}>
                {isBusy ? t('Looking…') : t('Find room')}
            </TactileButton>
        </form>
    );
}
