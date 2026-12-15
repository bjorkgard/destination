import { echo } from '@laravel/echo-react';
import { useEffect, useEffectEvent, useState } from 'react';
import { haveClocksParted } from '@/lib/live';

/** How often to ask while nothing else tells that something changed, in milliseconds. */
const ASK_INTERVAL = 5000;

/** How often to look whether the clock was set, in milliseconds. */
const CLOCK_INTERVAL = 1000;

const ANY_VERSION = Infinity;

/**
 * Follows a game or a lobby that others change too. The socket only tells that there is a newer version, and then the page
 * asks for what its own guest may see. While the socket is down, the page asks every few seconds.
 */
export function useUpdates<Answer>({
    gameId,
    version,
    isTimeUp = false,
    isPaused,
    request,
    onAnswer,
}: {
    /** Null when there is nothing to follow. The socket is then never opened. */
    gameId: string | null;
    /** The version that the page shows. */
    version: number;
    /** Whether the server is about to act for someone, so that news is due. */
    isTimeUp?: boolean;
    /** Whether a change by the person is on its way, so that a new position comes anyway. */
    isPaused: boolean;
    /** Null when there was no usable answer in time. It must always answer, because nothing else is asked until then. */
    request: () => Promise<Answer | null>;
    onAnswer: (answer: Answer, isBack: boolean) => void;
}) {
    const [isSocketOpen, setIsSocketOpen] = useState(false);
    const [hasFailed, setHasFailed] = useState(false);
    const [isLost, setIsLost] = useState(false);
    const [isAsking, setIsAsking] = useState(false);
    /** The version to ask for. Nothing is asked until it is newer than the shown one. */
    const [wanted, setWanted] = useState(0);
    const isFollowing = gameId !== null;
    const isPolling = isFollowing && (!isSocketOpen || hasFailed || isTimeUp);

    const ask = useEffectEvent(request);
    const handleAnswer = useEffectEvent((answer: Answer | null) => {
        setIsAsking(false);
        setHasFailed(answer === null);

        if (answer === null) {
            setIsLost(isLost || !isSocketOpen);
        } else {
            setIsLost(false);
            onAnswer(answer, isLost);
        }
    });

    useEffect(() => {
        if (gameId === null) {
            return;
        }

        const channel = `games.${gameId}`;
        const want = (next: number) =>
            setWanted((earlier) => Math.max(earlier, next));
        const wantAny = () => want(ANY_VERSION);
        const showStatus = () =>
            setIsSocketOpen(echo().connectionStatus() === 'connected');
        const clockLead = () => Date.now() - performance.now();
        let lead = clockLead();
        const clockTimer = setInterval(() => {
            const before = lead;
            lead = clockLead();

            if (haveClocksParted(before, lead)) {
                wantAny();
            }
        }, CLOCK_INTERVAL);
        const handleVisibility = () => {
            if (!document.hidden) {
                wantAny();
            }
        };

        // Something may have changed before the channel was open, also after the connection was lost.
        echo()
            .channel(channel)
            .listen('GameChanged', (news: { version: number }) =>
                want(news.version),
            )
            .subscribed(wantAny);
        const stopWatching = echo().connector.onConnectionChange(showStatus);
        showStatus();
        document.addEventListener('visibilitychange', handleVisibility);

        return () => {
            clearInterval(clockTimer);
            stopWatching();
            echo().leaveChannel(channel);
            document.removeEventListener('visibilitychange', handleVisibility);
        };
    }, [gameId]);

    useEffect(() => {
        if (isTimeUp) {
            setWanted(ANY_VERSION);
        }
    }, [isTimeUp]);

    useEffect(() => {
        if (!isPolling) {
            return;
        }

        const timer = setInterval(() => setWanted(ANY_VERSION), ASK_INTERVAL);

        return () => clearInterval(timer);
    }, [isPolling]);

    useEffect(() => {
        if (!isFollowing || isPaused || isAsking || wanted <= version) {
            return;
        }

        setIsAsking(true);
        setWanted(0);

        void ask().then(handleAnswer);
    }, [isFollowing, isPaused, isAsking, wanted, version]);

    return {
        isLost: isFollowing && isLost,
        isAsking,
        askNow: () => setWanted(ANY_VERSION),
    };
}
