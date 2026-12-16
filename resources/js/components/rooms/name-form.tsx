import { usePage } from '@inertiajs/react';
import { useState } from 'react';
import type { FormEvent } from 'react';
import { VisitErrorBanner } from '@/components/game/banner';
import type { VisitErrorTexts } from '@/components/game/banner';
import { GameButton } from '@/components/game/controls';
import InputError from '@/components/input-error';
import { TextField } from '@/components/rooms/text-field';
import { rememberGuideOffered } from '@/hooks/use-guide-offer';
import { useVisit } from '@/hooks/use-visit';
import type { VisitError } from '@/hooks/use-visit';
import type { User } from '@/types';
import type { RouteDefinition } from '@/wayfinder';
import { t } from '@/lib/i18n';

/** Asks a guest for the name that the others see, and goes into a room with it. A player who is logged in goes in under the handle. */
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
    const handle = usePage<{ auth: { user: User | null } }>().props.auth.user
        ?.handle;
    const [name, setName] = useState(suggestedName);
    const { visit, pending, error } = useVisit();
    const isBusy = pending !== null;
    const nameError =
        error?.kind === 'rejected' ? error.messages.name : undefined;

    function handleSubmit(event: FormEvent) {
        event.preventDefault();
        // Creating or joining a room is a first game too.
        rememberGuideOffered();
        visit('name', route, {
            data: typeof handle === 'string' ? {} : { name },
            findOut,
        });
    }

    return (
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            {typeof handle === 'string' ? (
                <div className="flex flex-col gap-2">
                    <p>
                        You play as{' '}
                        <strong className="wrap-anywhere">{handle}</strong>.
                    </p>
                    <InputError
                        role="alert"
                        message={nameError}
                        className="text-game-danger dark:text-game-danger"
                    />
                </div>
            ) : (
                <TextField
                    id="player-name"
                    name="name"
                    label={t('Your name')}
                    help={t('2 to 20 letters, digits, spaces or hyphens.')}
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    maxLength={20}
                    autoComplete="nickname"
                    spellCheck={false}
                    error={nameError}
                />
            )}
            {error !== null && nameError === undefined && (
                <VisitErrorBanner error={error} texts={errorTexts} />
            )}
            <GameButton type="submit" isBusy={isBusy} className="w-full">
                {isBusy ? busyLabel : label}
            </GameButton>
        </form>
    );
}
