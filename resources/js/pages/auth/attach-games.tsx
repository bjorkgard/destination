import { Head } from '@inertiajs/react';
import AttachGamesController from '@/actions/App/Http/Controllers/Games/AttachGamesController';
import { AuthForm, FormFailure } from '@/components/auth/auth-form';
import { TactileButton } from '@/components/table/tactile-button';
import { ordinal } from '@/lib/game';
import { t, tc } from '@/lib/i18n';

type GuestGame = {
    id: string;
    date: string;
    name: string;
    players: number;
    placement: number | null;
    hasWon: boolean | null;
    isFinished: boolean;
};

function gameStatus({ isFinished, placement, hasWon }: GuestGame): string {
    if (!isFinished) {
        return t('In progress');
    }

    if (hasWon !== null) {
        return hasWon ? t('Finished, won') : t('Finished, lost');
    }

    return placement === null
        ? t('Finished')
        : t('Finished, :place place', { place: ordinal(placement) });
}

/** Tells the server which games this page showed, so only those can be declined. */
function ListedGames({ games }: { games: GuestGame[] }) {
    return games.map((game) => (
        <input key={game.id} type="hidden" name="listed[]" value={game.id} />
    ));
}

/** After registering or logging in, when this browser has guest games. A shared computer may hold someone else's. */
export default function AttachGames({ games }: { games: GuestGame[] }) {
    return (
        <>
            <Head title={t('Attach your games')} />

            <AuthForm
                {...AttachGamesController.store.form()}
                className="flex flex-col gap-6"
            >
                {({ processing, failure }) => (
                    <>
                        <fieldset className="grid min-w-0 grid-cols-1 gap-2">
                            <legend className="mb-2 text-label">
                                {t('Games played in this browser')}
                            </legend>
                            {games.map((game) => (
                                <label
                                    key={game.id}
                                    className="flex min-h-12 cursor-pointer items-center gap-3 rounded-field border border-line p-3 has-checked:bg-sheet-soft has-focus-visible:focus-table"
                                >
                                    <input
                                        type="checkbox"
                                        name="games[]"
                                        value={game.id}
                                        defaultChecked
                                        className="size-5 shrink-0 accent-enamel focus-visible:outline-none"
                                    />
                                    <span className="grid min-w-0 wrap-break-word">
                                        <span className="text-label">
                                            {t(':date as :name', {
                                                date: game.date,
                                                name: game.name,
                                            })}
                                        </span>
                                        <span className="text-small text-ink-soft">
                                            {tc(
                                                ':count player|:count players',
                                                game.players,
                                            )}
                                            {' · '}
                                            {gameStatus(game)}
                                        </span>
                                    </span>
                                </label>
                            ))}
                        </fieldset>
                        <ListedGames games={games} />
                        <FormFailure kind={failure} />
                        <TactileButton type="submit" isBusy={processing}>
                            {t('Attach selected')}
                        </TactileButton>
                    </>
                )}
            </AuthForm>

            <AuthForm
                {...AttachGamesController.store.form()}
                className="flex flex-col gap-6"
            >
                {({ processing, failure }) => (
                    <>
                        <ListedGames games={games} />
                        <FormFailure kind={failure} />
                        <TactileButton
                            type="submit"
                            variant="white"
                            isBusy={processing}
                        >
                            {t('None of these')}
                        </TactileButton>
                    </>
                )}
            </AuthForm>
        </>
    );
}

AttachGames.layout = () => ({
    title: t('Attach your games'),
    description: t(
        'These games were played as a guest in this browser. Attach the ones that are yours, and they count for your account.',
    ),
});
