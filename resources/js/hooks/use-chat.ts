import { useHttp } from '@inertiajs/react';
import { echo } from '@laravel/echo-react';
import { useEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';
import { useUpdates } from '@/hooks/use-updates';
import {
    changeMemory,
    isFinal,
    problemOf,
    readMemory,
    unreadCount,
} from '@/lib/chat';
import type {
    ChatMemory,
    ChatMessage,
    ChatProblem,
    TabMemory,
} from '@/lib/chat';
import { reloadIfGated } from '@/lib/gate';
import { browserStorage } from '@/lib/guide';
import { inTime } from '@/lib/live';
import { index, store } from '@/routes/matches/chat';
import { store as storeTyping } from '@/routes/matches/chat/typing';

/** How often to ask although the page is on the channel, in milliseconds. A signal can be lost. */
const QUIET_INTERVAL = 30_000;

/** How long someone counts as writing after a signal, in milliseconds. */
const TYPING_TIME = 5000;

/** How often this page tells that it writes, in milliseconds. */
const TYPING_INTERVAL = 3000;

/** What the server sends with the page of a match that has a chat. */
export type ChatData = { gameId: string; channel: string };

export type ChatSeat = {
    seat: number;
    name: string;
    /** As CSS writes it. */
    color: string;
};

/** Everything that ChatButton and ChatPanel need. */
export type Chat = {
    seats: ChatSeat[];
    ownSeat: number;
    messages: ChatMessage[];
    hiddenSeats: number[];
    unread: number;
    /** What is written in the field. */
    text: string;
    problem: ChatProblem | null;
    isOpen: boolean;
    isLoading: boolean;
    isLost: boolean;
    isSending: boolean;
    /** Someone else is. */
    isTyping: boolean;
    /** Takes the focus when the person closes the panel. */
    buttonRef: RefObject<HTMLButtonElement | null>;
    toggle: () => void;
    close: () => void;
    write: (text: string) => void;
    send: () => void;
    hide: (seat: number) => void;
    show: (seat: number) => void;
};

/**
 * The chat of a match. Null when the match has none, and then no socket is opened. The page needs a key for each match,
 * so that nothing written in one is left in the next.
 *
 * @example
 * const chat = useChat({ chat: game.chat, seats, ownSeat: game.view.seat });
 *
 * {chat && <ChatButton chat={chat} />}
 * {chat && <ChatPanel chat={chat} className="h-64" />}
 */
export function useChat({
    chat,
    seats,
    ownSeat,
}: {
    chat: ChatData | null;
    seats: ChatSeat[];
    ownSeat: number;
}): Chat | null {
    const gameId = chat?.gameId ?? '';
    const [loaded, setLoaded] = useState<ChatMessage[] | null>(null);
    const [memory, setMemory] = useState(() => memoryOf(gameId));
    const [text, setText] = useState('');
    const [problem, setProblem] = useState<ChatProblem | null>(null);
    const [isOpen, setIsOpen] = useState(false);
    const [isInView, setIsInView] = useState(true);
    const [isSending, setIsSending] = useState(false);
    /** How many signals have come since nobody was writing. Each one starts the time again. */
    const [typingSignals, setTypingSignals] = useState(0);
    /** When this page last told that it writes. */
    const toldTyping = useRef(-Infinity);
    const buttonRef = useRef<HTMLButtonElement>(null);
    const list = useHttp<Record<string, never>, ChatMessage[]>({});
    const message = useHttp<{ text: string; seat: number }, null>({
        text: '',
        seat: 0,
    });
    const typing = useHttp<Record<string, never>, null>({});

    const isClosed = problem === 'closed';
    const isFollowing = chat !== null && !isClosed && problem !== 'expired';
    const messages = isClosed || loaded === null ? [] : loaded;
    const newest = messages.at(-1)?.id ?? 0;
    const isReading = chat !== null && isOpen && isInView;

    const { isLost, askNow } = useUpdates({
        channel: isFollowing ? chat.channel : null,
        event: 'ChatChanged',
        signal: 'ChatTyping',
        onSignal: () => setTypingSignals((signals) => signals + 1),
        // The messages have no version, so each piece of news is newer.
        version: 0,
        isPaused: isSending,
        request: () =>
            inTime((onCancelToken) =>
                list
                    .get(index.url(gameId), {
                        onCancelToken,
                        onHttpException: ({ status }) => handleStatus(status),
                    })
                    .catch(() => null),
            ),
        onAnswer: (next) => {
            if (next.some(({ id, seat }) => id > newest && seat !== ownSeat)) {
                setTypingSignals(0);
            }

            setLoaded(next);
        },
    });

    // A match can get its chat after the page was loaded.
    if (memory.id !== gameId) {
        setMemory(memoryOf(gameId));
    }

    // The browser remembers the matches that were used last, and this one is used now.
    useEffect(() => {
        if (gameId !== '') {
            remember((stored) => stored);
        }
    }, [gameId]);

    useEffect(() => {
        if (isReading && newest > memory.read) {
            remember((stored) => ({
                ...stored,
                read: Math.max(stored.read, newest),
            }));
        }
    }, [isReading, newest, memory.read]);

    useEffect(() => {
        const look = () => setIsInView(!document.hidden);

        look();
        document.addEventListener('visibilitychange', look);

        return () => document.removeEventListener('visibilitychange', look);
    }, []);

    useEffect(() => {
        if (!isFollowing || !isInView) {
            return;
        }

        const timer = setInterval(askNow, QUIET_INTERVAL);

        return () => clearInterval(timer);
        // askNow only sets a state, so an older one does the same.
    }, [isFollowing, isInView]);

    useEffect(() => {
        if (typingSignals === 0) {
            return;
        }

        const timer = setTimeout(() => setTypingSignals(0), TYPING_TIME);

        return () => clearTimeout(timer);
    }, [typingSignals]);

    function remember(change: (stored: ChatMemory) => ChatMemory) {
        setMemory(changeMemory(browserStorage(), memory, change));
    }

    /** Any refusal can tell that the chat has ended here. Only that of a message tells more. */
    function handleStatus(status: number, isMessage = false) {
        if (reloadIfGated(status)) {
            return;
        }

        const next = problemOf(status);

        if (isMessage || isFinal(next)) {
            tell(next);
        }
    }

    function tell(next: ChatProblem) {
        // Closed wins over everything, since the messages must go.
        setProblem((earlier) =>
            next !== 'closed' && isFinal(earlier) ? earlier : next,
        );
    }

    function write(next: string) {
        setText(next);
        setProblem((earlier) => (earlier === 'not_sent' ? null : earlier));

        const now = performance.now();

        if (
            next.trim() === '' ||
            isFinal(problem) ||
            now - toldTyping.current < TYPING_INTERVAL
        ) {
            return;
        }

        toldTyping.current = now;

        const socketId = echo().socketId();

        // Nobody misses a signal that did not arrive.
        typing
            .post(storeTyping.url(gameId), {
                headers: socketId ? { 'X-Socket-ID': socketId } : {},
                onHttpException: ({ status }) => handleStatus(status),
            })
            .catch(() => null);
    }

    async function send() {
        const body = text.trim();

        if (body === '' || isSending || isFinal(problem)) {
            return;
        }

        setIsSending(true);
        setProblem(null);

        message.transform(() => ({ text: body, seat: ownSeat }));
        await inTime((onCancelToken) =>
            message
                .post(store.url(gameId), {
                    onCancelToken,
                    // What was written since then stays.
                    onSuccess: () =>
                        setText((now) =>
                            now.startsWith(text) ? now.slice(text.length) : now,
                        ),
                    onError: () => tell('refused'),
                    onNetworkError: () => tell('not_sent'),
                    onCancel: () => tell('not_sent'),
                    onHttpException: ({ status }) => handleStatus(status, true),
                })
                .catch(() => null),
        );

        setIsSending(false);
        askNow();
    }

    if (chat === null) {
        return null;
    }

    return {
        seats,
        ownSeat,
        messages,
        hiddenSeats: memory.hidden,
        // What is being read is marked as read a moment later.
        unread: isReading ? 0 : unreadCount(messages, ownSeat, memory),
        text,
        problem,
        isOpen,
        isLoading: loaded === null && isFollowing,
        isLost,
        isSending,
        isTyping: typingSignals > 0,
        buttonRef,
        toggle: () => {
            if (!isOpen) {
                askNow();
            }

            setIsOpen(!isOpen);
        },
        close: () => setIsOpen(false),
        write,
        send: () => void send(),
        hide: (seat) =>
            remember((stored) => ({
                ...stored,
                hidden: [...without(stored.hidden, seat), seat],
            })),
        show: (seat) =>
            remember((stored) => ({
                ...stored,
                hidden: without(stored.hidden, seat),
            })),
    };
}

function memoryOf(gameId: string): TabMemory {
    return { ...readMemory(browserStorage(), gameId), isKept: true };
}

function without(seats: number[], seat: number): number[] {
    return seats.filter((other) => other !== seat);
}
