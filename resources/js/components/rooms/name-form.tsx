import { useState } from 'react';
import type { FormEvent } from 'react';
import { VisitErrorBanner } from '@/components/game/banner';
import type { VisitErrorTexts } from '@/components/game/banner';
import { GameButton } from '@/components/game/controls';
import { TextField } from '@/components/rooms/text-field';
import { useVisit } from '@/hooks/use-visit';
import type { VisitError } from '@/hooks/use-visit';
import type { RouteDefinition } from '@/wayfinder';

/** Asks for the name that the others see, and goes into a room with it. */
export function NameForm({
    route,
    suggestedName,
    label,
    busyLabel,
    errorTexts,
    findOut,
}: {
    route: RouteDefinition<'post'>;
    suggestedName: string;
    label: string;
    busyLabel: string;
    errorTexts: VisitErrorTexts;
    findOut?: () => Promise<VisitError>;
}) {
    const [name, setName] = useState(suggestedName);
    const { visit, pending, error } = useVisit();
    const isBusy = pending !== null;
    const nameError =
        error?.kind === 'rejected' ? error.messages.name : undefined;

    function handleSubmit(event: FormEvent) {
        event.preventDefault();
        visit('name', route, { data: { name }, findOut });
    }

    return (
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            <TextField
                id="player-name"
                name="name"
                label="Your name"
                help="2 to 20 letters, digits, spaces or hyphens."
                value={name}
                onChange={(event) => setName(event.target.value)}
                maxLength={20}
                autoComplete="nickname"
                spellCheck={false}
                error={nameError}
            />
            {error !== null && nameError === undefined && (
                <VisitErrorBanner error={error} texts={errorTexts} />
            )}
            <GameButton type="submit" isBusy={isBusy} className="w-full">
                {isBusy ? busyLabel : label}
            </GameButton>
        </form>
    );
}
