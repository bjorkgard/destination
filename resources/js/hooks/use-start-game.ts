import { router } from '@inertiajs/react';
import { useState } from 'react';
import { rememberGuideOffered } from '@/hooks/use-guide-offer';
import { reloadIfGated } from '@/lib/gate';
import { PATIENCE } from '@/lib/live';
import { store } from '@/routes/destination-goteborg/play';
import type { BotLevel } from '@/types/game';

export type StartError =
    | 'offline'
    | 'server'
    | 'rejected'
    | 'expired'
    /** There was no answer, so the server may have started it. */
    | 'unconfirmed';

/**
 * Starts a game and goes to its page. A second start waits for the first, because two at once can lose a game. A start
 * without an answer is given up, never sent again.
 */
export function useStartGame() {
    const [isStarting, setIsStarting] = useState(false);
    const [error, setError] = useState<StartError | null>(null);

    function start(bots: BotLevel[]) {
        if (isStarting) {
            return;
        }

        let timer: ReturnType<typeof setTimeout>;

        setError(null);
        setIsStarting(true);
        rememberGuideOffered();

        router.post(
            store(),
            { bots },
            {
                onCancelToken: ({ cancel }) => {
                    timer = setTimeout(cancel, PATIENCE);
                },
                onError: () => setError('rejected'),
                onHttpException: ({ status }) => {
                    if (reloadIfGated(status)) {
                        return false;
                    }

                    setError(status === 419 ? 'expired' : 'server');

                    return false;
                },
                onNetworkError: () => {
                    setError('offline');

                    return false;
                },
                onFinish: ({ cancelled }) => {
                    clearTimeout(timer);

                    if (cancelled) {
                        setError('unconfirmed');
                    }

                    setIsStarting(false);
                },
            },
        );
    }

    return { start, isStarting, error };
}
