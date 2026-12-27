/** A message as the server sends it. The page knows the names by seat. */
export type ChatMessage = { id: number; seat: number; text: string };

/** What the browser remembers about the chat of one match: the last message read, and the seats that are hidden. */
export type ChatMemory = { id: string; read: number; hidden: number[] };

/** The copy of one tab. It counts over the stored entry only when that could not be written. */
export type TabMemory = ChatMemory & { isKept: boolean };

/** Why a message was not sent, or why the chat has ended for this page. */
export type ChatProblem =
    | 'too_fast'
    | 'refused'
    | 'not_sent'
    | 'other_player'
    | 'closed'
    | 'expired';

/** The same as on the server, which counts an emoji as fewer. */
export const MAX_LENGTH = 300;

const STORAGE_KEY = 'chat';

/** How many matches the browser remembers. */
const KEPT_MATCHES = 20;

/** How far from its end a list still counts as being there, in pixels. */
const BOTTOM_TOLERANCE = 8;

export function unreadCount(
    messages: ChatMessage[],
    ownSeat: number,
    { read, hidden }: ChatMemory,
): number {
    return messages.filter(
        ({ id, seat }) =>
            id > read && seat !== ownSeat && !hidden.includes(seat),
    ).length;
}

export function readMemory(
    storage: Storage | undefined,
    gameId: string,
): ChatMemory {
    return findStored(storage, gameId) ?? { id: gameId, read: 0, hidden: [] };
}

/** Starts from the stored entry, since another tab can have changed it. */
export function changeMemory(
    storage: Storage | undefined,
    { isKept, ...own }: TabMemory,
    change: (memory: ChatMemory) => ChatMemory,
): TabMemory {
    const stored = isKept ? findStored(storage, own.id) : undefined;
    const next = change(stored ?? own);

    return { ...next, isKept: writeMemory(storage, next) };
}

/** The match becomes the one that was used last. The answer is whether it could be kept. */
export function writeMemory(
    storage: Storage | undefined,
    memory: ChatMemory,
): boolean {
    if (storage === undefined) {
        return false;
    }

    const others = readAll(storage).filter(({ id }) => id !== memory.id);

    try {
        storage.setItem(
            STORAGE_KEY,
            JSON.stringify([memory, ...others].slice(0, KEPT_MATCHES)),
        );

        return true;
    } catch {
        // Nothing to keep it in. It lasts until the page is loaded again.
        return false;
    }
}

function findStored(
    storage: Storage | undefined,
    gameId: string,
): ChatMemory | undefined {
    return readAll(storage).find(({ id }) => id === gameId);
}

function readAll(storage: Storage | undefined): ChatMemory[] {
    try {
        const kept: unknown = JSON.parse(storage?.getItem(STORAGE_KEY) ?? '[]');

        return Array.isArray(kept) ? kept.filter(isMemory) : [];
    } catch {
        return [];
    }
}

function isMemory(value: unknown): value is ChatMemory {
    const { id, read, hidden } = (value ?? {}) as Partial<ChatMemory>;

    return (
        typeof id === 'string' &&
        typeof read === 'number' &&
        Array.isArray(hidden) &&
        hidden.every((seat) => typeof seat === 'number')
    );
}

export function problemOf(status: number): ChatProblem {
    switch (status) {
        case 404:
            return 'closed';
        case 409:
            return 'other_player';
        case 419:
            return 'expired';
        case 429:
            return 'too_fast';
        default:
            return 'not_sent';
    }
}

/** Whether nothing more can be sent before the page is loaded again. */
export function isFinal(problem: ChatProblem | null): boolean {
    return (
        problem === 'closed' ||
        problem === 'expired' ||
        problem === 'other_player'
    );
}

export function isAtBottom({
    scrollTop,
    scrollHeight,
    clientHeight,
}: Pick<Element, 'scrollTop' | 'scrollHeight' | 'clientHeight'>): boolean {
    return scrollHeight - scrollTop - clientHeight < BOTTOM_TOLERANCE;
}
