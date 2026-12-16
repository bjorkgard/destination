import { router } from '@inertiajs/react';
import { useState } from 'react';
import { rememberGuideOffered } from '@/hooks/use-guide-offer';
import { reloadIfGated } from '@/lib/gate';
import { store } from '@/routes/games';
import type { BotLevel } from '@/types/game';

export type StartError = 'offline' | 'server' | 'rejected' | 'expired';

/** Starts a game and goes to its page. A second start waits for the first, because two at once can lose a game. */
export function useStartGame() {
    const [isStarting, setIsStarting] = useState(false);
    const [error, setError] = useState<StartError | null>(null);

    function start(bots: BotLevel[]) {
        if (isStarting) {
            return;
        }

        setError(null);
        setIsStarting(true);
        rememberGuideOffered();

        router.post(
            store(),
            { bots },
            {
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
                onFinish: () => setIsStarting(false),
            },
        );
    }

    return { start, isStarting, error };
}
