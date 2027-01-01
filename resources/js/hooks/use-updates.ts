import { echo } from '@laravel/echo-react';
import { useEffect, useEffectEvent, useState } from 'react';
import { haveClocksParted, mustPollAfter } from '@/lib/live';
import type { SocketNews } from '@/lib/live';

/** How often to ask while nothing else tells that something changed, in milliseconds. */
const ASK_INTERVAL = 5000;

/** How often to look whether the clock was set, in milliseconds. */
const CLOCK_INTERVAL = 1000;

const ANY_VERSION = Infinity;

/** How the server marks a channel that it lets only some join. Echo adds it by itself. */
const PRIVATE_PREFIX = 'private-';

/**
 * Follows a game or a lobby that others change too. The socket only tells that there is a newer version, and then the page
 * asks for what its own guest may see. While the page is not on the channel, it asks every few seconds.
 */
export function useUpdates<Answer>({
    channel,
    event = 'GameChanged',
    signal,
    onSignal,
    version,
    isTimeUp = false,
    isPaused,
    request,
    onAnswer,
}: {
    /** The name as the server sends it with the page. Null when there is nothing to follow. The socket is then never opened. */
    channel: string | null;
    /** What tells that there is something newer. News without a version means that the page should ask now. */
    event?: string;
    /** Another event on the channel. It only tells that something happens, so nothing is asked. */
    signal?: string;
    onSignal?: () => void;
    /** The version that the page shows. */
    version: number;
    /** Whether the server is about to act for someone, so that news is due. */
    isTimeUp?: boolean;
    /** Whether a change by the person is on its way, so that a new position comes anyway. */
    isPaused: boolean;
    /** Null when there was no usable answer in time. It must always answer, because nothing else is asked until then. */
    request: () => Promise<Answer | null>;
    /**
     * `isBack` is after a connection that was lost. `isCatchingUp` is for the first answer after any break, also one too
     * short to be noticed, since it can hold what the page has missed.
     */
    onAnswer: (answer: Answer, isBack: boolean, isCatchingUp: boolean) => void;
}) {
    const [isOffChannel, setIsOffChannel] = useState(true);
    const [hasFailed, setHasFailed] = useState(false);
    const [isLost, setIsLost] = useState(false);
    const [isAsking, setIsAsking] = useState(false);
    /** The version to ask for. Nothing is asked until it is newer than the shown one. */
    const [wanted, setWanted] = useState(0);
    /** How many times the page has fallen off the channel, and how many of them an answer has caught up with. */
    const [breaks, setBreaks] = useState(0);
    const [caughtUp, setCaughtUp] = useState(0);
    const isFollowing = channel !== null;
    const isPolling = isFollowing && (isOffChannel || hasFailed || isTimeUp);

    const hearSignal = useEffectEvent(() => onSignal?.());
    const handleAnswer = useEffectEvent(
        (answer: Answer | null, asked: number) => {
            setIsAsking(false);
            setHasFailed(answer === null);

            if (answer === null) {
                setIsLost(isLost || isOffChannel);
            } else {
                setIsLost(false);
                setCaughtUp(asked);
                onAnswer(answer, isLost, asked > caughtUp);
            }
        },
    );
    const ask = useEffectEvent(() => {
        // One that breaks while the answer is on its way is not in it.
        void request().then((answer) => handleAnswer(answer, breaks));
    });

    useEffect(() => {
        if (channel === null) {
            return;
        }

        const isPrivate = channel.startsWith(PRIVATE_PREFIX);
        const name = isPrivate ? channel.slice(PRIVATE_PREFIX.length) : channel;
        const want = (next: number) =>
            setWanted((earlier) => Math.max(earlier, next));
        const wantAny = () => want(ANY_VERSION);
        const hear = (news: SocketNews) =>
            setIsOffChannel((isOff) => mustPollAfter(news, isOff));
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

        const joined = isPrivate ? echo().private(name) : echo().channel(name);

        if (signal !== undefined) {
            joined.listen(signal, () => hearSignal());
        }

        // Something may have changed before the channel was open, also after the connection was lost.
        joined
            .listen(event, (news: { version?: number }) =>
                want(news.version ?? ANY_VERSION),
            )
            .subscribed(() => {
                hear('subscribed');
                wantAny();
            });
        const stopWatching = echo().connector.onConnectionChange(hear);
        document.addEventListener('visibilitychange', handleVisibility);

        return () => {
            clearInterval(clockTimer);
            stopWatching();
            // Unlike leaveChannel(), this leaves a private channel too.
            echo().leave(name);
            setIsOffChannel(true);
            document.removeEventListener('visibilitychange', handleVisibility);
        };
    }, [channel, event, signal]);

    // Only a cleanup: it runs when the page falls off the channel, and that counts the break.
    useEffect(() => {
        if (!isOffChannel) {
            return () => setBreaks((earlier) => earlier + 1);
        }
    }, [isOffChannel]);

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

        ask();
    }, [isFollowing, isPaused, isAsking, wanted, version]);

    return {
        isLost: isFollowing && isLost,
        isAsking,
        askNow: () => setWanted(ANY_VERSION),
    };
}
