import { useState } from 'react';
import type { ChangeEvent, FormEvent } from 'react';
import type { VisitErrorTexts } from '@/components/game/banner';
import { focusPageHeading } from '@/components/rooms/page-heading';
import { useVisit } from '@/hooks/use-visit';
import { cleanCode, codeError } from '@/games/destination-goteborg/lib/room';
import { show } from '@/routes/destination-goteborg/rooms';
import { t } from '@/lib/i18n';

const FIELD_ID = 'room-code';

/** What to say when the visit fails. A function, so the texts are translated when they are shown. */
export const findRoomErrors = (): VisitErrorTexts => ({
    offline: t('No connection. Try again.'),
    server: t('Something went wrong. Try again.'),
    limited: t('Too many wrong codes. Wait a minute and try again.'),
});

/** The room code that a person types, and the visit to its room. Each form draws its own field and button. */
export function useFindRoom(code = '') {
    const [input, setInput] = useState(code);
    const [fieldError, setFieldError] = useState<string | null>(null);
    const { visit, pending, error } = useVisit();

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

    return {
        field: {
            id: FIELD_ID,
            name: 'code',
            value: input,
            onChange: (event: ChangeEvent<HTMLInputElement>) =>
                setInput(event.target.value),
            autoComplete: 'off',
            autoCapitalize: 'characters',
            spellCheck: false,
        },
        /** Why the code cannot be right, or null. */
        fieldError,
        /** Why the visit failed, or null. */
        error,
        isBusy: pending !== null,
        handleSubmit,
    };
}
