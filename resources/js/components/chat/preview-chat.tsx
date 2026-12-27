import { useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { playerColor } from '@/components/game/badges';
import { TableSurface } from '@/components/table/table-surface';
import type { Chat } from '@/hooks/use-chat';
import { cn } from '@/lib/utils';
import { ChatButton } from './chat-button';
import { ChatPanel } from './chat-panel';

const SEATS = ['Anna', 'Bo', 'Kungsportsavenyn2026', 'Dag', 'Eva'].map(
    (name, seat) => ({ seat, name, color: playerColor(seat) }),
);

const MESSAGES = [
    { id: 1, seat: 1, text: 'Who has two of the ferry cards?' },
    { id: 2, seat: 0, text: 'I do' },
    {
        id: 3,
        seat: 2,
        text: 'Then I take the long way round, and you meet me there on your next turn. https://example.test/is-not-a-link',
    },
    { id: 4, seat: 3, text: 'Averyveryverylongwordwithoutasinglespaceinit' },
    { id: 5, seat: 4, text: 'Yes!' },
];

type Case = { name: string; chat?: Partial<Chat>; className?: string };

const BUTTONS: Case[] = [
    { name: 'Nothing new' },
    { name: 'One new message', chat: { unread: 1 } },
    { name: 'Many new messages', chat: { unread: 100 } },
];

const PANELS: Case[] = [
    { name: 'With messages' },
    { name: 'Loading', chat: { isLoading: true, messages: [] } },
    { name: 'Empty', chat: { messages: [] } },
    { name: 'Someone is writing', chat: { isTyping: true } },
    {
        name: 'A player is hidden',
        chat: { hiddenSeats: [1], messages: MESSAGES.slice(0, 2) },
    },
    { name: 'Sending', chat: { isSending: true, text: 'On my way' } },
    { name: 'Too fast', chat: { problem: 'too_fast', text: 'On my way' } },
    { name: 'Not sent', chat: { problem: 'not_sent', text: 'On my way' } },
    { name: 'Refused', chat: { problem: 'refused', text: 'On my way' } },
    { name: 'Connection lost', chat: { isLost: true } },
    { name: 'Closed, or no seat', chat: { problem: 'closed', messages: [] } },
    {
        name: 'Another player now',
        chat: { problem: 'other_player', text: 'On my way' },
    },
    {
        name: 'Session expired',
        chat: { problem: 'expired', text: 'On my way' },
    },
    { name: '100 px high', className: 'h-25' },
    {
        name: '100 px high, too fast',
        chat: { problem: 'too_fast', text: 'On my way' },
        className: 'h-25',
    },
    { name: '244 px wide', className: 'h-53 w-61' },
];

/** Every state of the chat. Nothing is sent, but the panels open, close and hide. */
export function PreviewChat() {
    return (
        <TableSurface className="py-6 sm:p-6">
            <TableSurface
                material="felt"
                className="mx-auto grid max-w-5xl grid-cols-1 gap-8 px-3 py-8 max-sm:rounded-none sm:p-8"
            >
                <h2 className="text-heading">Chat</h2>
                <div className="flex flex-wrap items-end gap-x-6 gap-y-8">
                    {BUTTONS.map((state) => (
                        <ChatCase key={state.name} {...state} />
                    ))}
                </div>
                <div className="flex flex-wrap items-start gap-x-6 gap-y-10">
                    {PANELS.map((state) => (
                        <ChatCase
                            key={state.name}
                            {...state}
                            chat={{ isOpen: true, ...state.chat }}
                        />
                    ))}
                </div>
            </TableSurface>
        </TableSurface>
    );
}

function ChatCase({ name, chat: changes, className }: Case): ReactNode {
    const [chat, setChat] = useState({
        messages: MESSAGES,
        hiddenSeats: [] as number[],
        unread: 0,
        text: '',
        problem: null,
        isOpen: false,
        isLoading: false,
        isLost: false,
        isSending: false,
        isTyping: false,
        ...changes,
    });
    const buttonRef = useRef<HTMLButtonElement>(null);
    const change = (next: Partial<Chat>) => setChat({ ...chat, ...next });
    const live: Chat = {
        ...chat,
        seats: SEATS,
        ownSeat: 0,
        buttonRef,
        toggle: () => change({ isOpen: !chat.isOpen, unread: 0 }),
        close: () => change({ isOpen: false }),
        write: (text) => change({ text }),
        send: () => {},
        hide: (seat) => change({ hiddenSeats: [...chat.hiddenSeats, seat] }),
        show: (seat) =>
            change({
                hiddenSeats: chat.hiddenSeats.filter((other) => other !== seat),
            }),
    };

    return (
        <figure className="flex w-88 max-w-full flex-col items-start gap-3">
            <figcaption className="text-small">{name}</figcaption>
            <ChatButton chat={live} />
            <ChatPanel chat={live} className={cn('h-72 w-full', className)} />
        </figure>
    );
}
