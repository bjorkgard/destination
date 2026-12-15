import { Form, Head } from '@inertiajs/react';
import AttachGamesController from '@/actions/App/Http/Controllers/Games/AttachGamesController';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { ordinal, plural } from '@/lib/game';

type GuestGame = {
    id: string;
    date: string;
    name: string;
    players: number;
    placement: number | null;
    isFinished: boolean;
};

function gameStatus({ isFinished, placement }: GuestGame): string {
    if (!isFinished) {
        return 'In progress';
    }

    return placement === null
        ? 'Finished'
        : `Finished, ${ordinal(placement)} place`;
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
            <Head title="Attach your games" />
            <div className="flex flex-col gap-4">
                <Form
                    {...AttachGamesController.store.form()}
                    disableWhileProcessing
                    className="flex flex-col gap-6"
                >
                    {({ processing }) => (
                        <>
                            <fieldset className="grid gap-2">
                                <legend className="mb-2 text-sm font-medium">
                                    Games played in this browser
                                </legend>
                                {games.map((game) => (
                                    <label
                                        key={game.id}
                                        className="flex min-h-11 cursor-pointer items-center gap-3 rounded-md border border-input p-3 text-sm has-checked:border-game-blue has-checked:bg-game-tint/40 has-focus-visible:ring-[3px] has-focus-visible:ring-ring/50"
                                    >
                                        <input
                                            type="checkbox"
                                            name="games[]"
                                            value={game.id}
                                            defaultChecked
                                            className="size-4 shrink-0 accent-game-blue focus-visible:outline-none"
                                        />
                                        <span className="grid min-w-0 wrap-break-word">
                                            <span className="font-medium">
                                                {game.date} as {game.name}
                                            </span>
                                            <span className="text-muted-foreground">
                                                {plural(game.players, 'player')}
                                                {' · '}
                                                {gameStatus(game)}
                                            </span>
                                        </span>
                                    </label>
                                ))}
                            </fieldset>
                            <ListedGames games={games} />
                            <Button type="submit" className="w-full">
                                {processing && <Spinner />}
                                Attach selected
                            </Button>
                        </>
                    )}
                </Form>
                <Form
                    {...AttachGamesController.store.form()}
                    disableWhileProcessing
                >
                    <ListedGames games={games} />
                    <Button type="submit" variant="outline" className="w-full">
                        None of these
                    </Button>
                </Form>
            </div>
        </>
    );
}

AttachGames.layout = {
    title: 'Attach your games',
    description:
        'These games were played as a guest in this browser. Attach the ones that are yours, and they count for your account.',
};
