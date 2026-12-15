import { useState } from 'react';
import type { FormEvent } from 'react';
import { VisitErrorBanner } from '@/components/game/banner';
import { GameButton } from '@/components/game/controls';
import { focusPageHeading } from '@/components/rooms/page-heading';
import { TextField } from '@/components/rooms/text-field';
import { useVisit } from '@/hooks/use-visit';
import { cleanCode, codeError } from '@/lib/room';
import { show } from '@/routes/rooms';

const FIELD_ID = 'room-code';

const ERRORS = {
    offline: 'No connection. Try again.',
    server: 'Something went wrong. Try again.',
    limited: 'Too many wrong codes. Wait a minute and try again.',
};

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
                label="Room code"
                help="6 letters and digits. You get it from the person who made the room."
                value={input}
                onChange={(event) => setInput(event.target.value)}
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                className="tracking-widest uppercase tabular-nums"
                error={inputError ?? undefined}
            />
            {error !== null && (
                <VisitErrorBanner error={error} texts={ERRORS} />
            )}
            <GameButton
                type="submit"
                variant="outline"
                isBusy={isBusy}
                className="w-full"
            >
                {isBusy ? 'Looking…' : 'Find room'}
            </GameButton>
        </form>
    );
}
