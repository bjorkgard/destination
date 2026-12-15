import { useState } from 'react';
import type { FormEvent } from 'react';
import { VisitErrorBanner } from '@/components/game/banner';
import { GameButton } from '@/components/game/controls';
import { CardPage } from '@/components/rooms/card-page';
import { TextField } from '@/components/rooms/text-field';
import { useVisit } from '@/hooks/use-visit';
import { store } from '@/routes/site-password';

const ERRORS = {
    offline: 'No connection. Try again.',
    server: 'Something went wrong. Try again.',
    limited: 'Too many tries. Wait a minute and try again.',
};

export default function SitePassword() {
    const [password, setPassword] = useState('');
    const { visit, pending, error } = useVisit();
    const isBusy = pending !== null;
    const passwordError =
        error?.kind === 'rejected' ? error.messages.password : undefined;

    function handleSubmit(event: FormEvent) {
        event.preventDefault();
        visit('password', store(), { data: { password } });
    }

    return (
        <CardPage title="Password" heading="This game is in testing">
            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
                <TextField
                    id="site-password"
                    name="password"
                    type="password"
                    label="Password"
                    help="Enter the password you were given."
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    autoComplete="current-password"
                    autoFocus
                    error={passwordError}
                />
                {error !== null && passwordError === undefined && (
                    <VisitErrorBanner error={error} texts={ERRORS} />
                )}
                <GameButton type="submit" isBusy={isBusy} className="w-full">
                    {isBusy ? 'Checking…' : 'Continue'}
                </GameButton>
            </form>
        </CardPage>
    );
}
