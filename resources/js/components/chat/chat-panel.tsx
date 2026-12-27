import { WifiOff, X } from 'lucide-react';
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import type { KeyboardEvent, SubmitEvent } from 'react';
import { PaperPanel } from '@/components/table/paper-panel';
import { FIELD, SheetError } from '@/components/table/sheet-field';
import { TactileButton } from '@/components/table/tactile-button';
import type { Chat, ChatSeat } from '@/hooks/use-chat';
import { useFocusFallback } from '@/hooks/use-focus-fallback';
import { isAtBottom, isFinal, MAX_LENGTH } from '@/lib/chat';
import type { ChatMessage, ChatProblem } from '@/lib/chat';
import { t } from '@/lib/i18n';
import { cn } from '@/lib/utils';

/**
 * The messages of a match and the field to write in. Not a dialog, so the match goes on beside it. The game gives it its
 * place and height, down to 100 px, where the heading is only for screen readers. Keep it on the page while it is closed:
 * it then draws nothing, and knows to take the focus when it opens.
 *
 * @example
 * {chat && <ChatPanel chat={chat} className="h-64" />}
 */
export function ChatPanel({
    chat,
    className,
}: {
    chat: Chat;
    className?: string;
}) {
    const { isOpen, problem } = chat;
    const isClosed = problem === 'closed';
    const headingId = useId();
    const statusId = useId();
    const heading = useRef<HTMLHeadingElement>(null);
    const wasOpen = useRef(isOpen);
    // The field and the messages go when the chat closes.
    const focusHandlers = useFocusFallback(headingId);

    // To the heading and not the field, so that a phone does not raise its keyboard.
    useEffect(() => {
        if (isOpen && !wasOpen.current) {
            heading.current?.focus();
        }

        wasOpen.current = isOpen;
    }, [isOpen]);

    function dismiss() {
        chat.close();
        chat.buttonRef.current?.focus();
    }

    function handleKeyDown(event: KeyboardEvent) {
        if (event.key === 'Escape' && !event.nativeEvent.isComposing) {
            // The table lets go of a choice on Escape too.
            event.preventDefault();
            dismiss();
        }
    }

    return (
        <PaperPanel
            isOpen={isOpen}
            role="region"
            aria-labelledby={headingId}
            onKeyDown={handleKeyDown}
            {...focusHandlers}
            className={cn('@container-size relative min-h-25', className)}
        >
            {isOpen && (
                <div className="flex h-full flex-col">
                    <h2
                        ref={heading}
                        id={headingId}
                        tabIndex={-1}
                        className="shrink-0 rounded-sheet py-2.5 ps-3 pe-12 text-heading outline-none focus-visible:focus-table-inset [@container(max-height:11rem)]:sr-only"
                    >
                        {t('Chat')}
                    </h2>
                    {!isClosed && (
                        <Messages
                            chat={chat}
                            // What had the focus goes away.
                            onHideOrShow={() => heading.current?.focus()}
                        />
                    )}
                    {/* The same element in every state, as only a change inside it is read out. */}
                    <div id={statusId} role="status" className="shrink-0">
                        <Status problem={problem} isLost={chat.isLost} />
                    </div>
                    {!isClosed && <Composer chat={chat} statusId={statusId} />}
                    {/* Last, so that Tab comes to the messages and the field first. */}
                    <button
                        type="button"
                        onClick={dismiss}
                        className="absolute end-0 top-0 inline-flex size-11 cursor-pointer items-center justify-center rounded-sheet outline-none hover:bg-sheet-soft focus-visible:focus-table-inset"
                    >
                        <X className="size-5" aria-hidden />
                        <span className="sr-only">{t('Close')}</span>
                    </button>
                </div>
            )}
        </PaperPanel>
    );
}

function Messages({
    chat,
    onHideOrShow,
}: {
    chat: Chat;
    onHideOrShow: () => void;
}) {
    const { seats, messages, hiddenSeats, isLoading } = chat;
    const list = useRef<HTMLDivElement>(null);
    const isFollowing = useRef(true);
    /** The message whose name is pressed. */
    const [askedId, setAskedId] = useState<number | null>(null);

    // After every update, since the game can also have changed the height.
    useLayoutEffect(() => {
        if (list.current !== null && isFollowing.current) {
            list.current.scrollTop = list.current.scrollHeight;
        }
    });

    return (
        <div
            ref={list}
            role="group"
            aria-label={t('Messages')}
            tabIndex={0}
            onScroll={({ currentTarget }) => {
                isFollowing.current = isAtBottom(currentTarget);
            }}
            className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 text-body outline-none focus-visible:focus-table-inset [@container(max-height:11rem)]:pe-12"
        >
            <div
                // A new log is not read out, so nobody hears a hundred old messages when they have loaded.
                key={isLoading ? 'loading' : 'loaded'}
                role="log"
                aria-busy={isLoading || undefined}
            >
                {hiddenSeats.map((seat) => (
                    <HiddenRow
                        key={`hidden-${seat}`}
                        name={nameOf(seats, seat)}
                        onShow={() => {
                            chat.show(seat);
                            onHideOrShow();
                        }}
                    />
                ))}
                {messages
                    .filter(({ seat }) => !hiddenSeats.includes(seat))
                    .map((message) => (
                        <Message
                            key={message.id}
                            message={message}
                            seat={findSeat(seats, message.seat)}
                            isOwn={message.seat === chat.ownSeat}
                            isAsked={message.id === askedId}
                            onAsk={() =>
                                setAskedId(
                                    message.id === askedId ? null : message.id,
                                )
                            }
                            onHide={() => {
                                chat.hide(message.seat);
                                setAskedId(null);
                                onHideOrShow();
                            }}
                        />
                    ))}
            </div>
            {!isLoading && messages.length === 0 && (
                <p className="py-1 text-ink-soft">
                    {t(
                        'No messages yet. Only the players in this match can read them.',
                    )}
                </p>
            )}
            {chat.isTyping && (
                <p className="flex items-center gap-2 py-1 text-small text-ink-soft">
                    {t('Someone is writing')}
                    <span aria-hidden className="flex gap-1">
                        <Dot />
                        <Dot className="[animation-delay:300ms]" />
                        <Dot className="[animation-delay:600ms]" />
                    </span>
                </p>
            )}
        </div>
    );
}

/** They stand still with reduced motion, as the pulse of the platform does. */
function Dot({ className }: { className?: string }) {
    return (
        <span
            className={cn(
                'size-1.5 animate-pulse rounded-full bg-ink-soft',
                className,
            )}
        />
    );
}

function findSeat(seats: ChatSeat[], seat: number): ChatSeat | undefined {
    return seats.find((other) => other.seat === seat);
}

function nameOf(seats: ChatSeat[], seat: number): string {
    return findSeat(seats, seat)?.name ?? '';
}

function Message({
    message,
    seat,
    isOwn,
    isAsked,
    onAsk,
    onHide,
}: {
    message: ChatMessage;
    seat: ChatSeat | undefined;
    isOwn: boolean;
    isAsked: boolean;
    onAsk: () => void;
    onHide: () => void;
}) {
    const name = seat?.name ?? '';
    // The height of the line is the height to press, and keeps the name on the line of the text.
    const nameClass = 'me-2 text-label leading-11';
    const label = (
        <>
            <span
                aria-hidden
                className="me-1.5 inline-block size-3.5 rounded-full border-2 border-key align-[-2px]"
                style={{ backgroundColor: seat?.color }}
            />
            <bdi>{name}</bdi>
        </>
    );

    return (
        <div className="wrap-anywhere">
            {isOwn ? (
                <span className={nameClass}>{label}</span>
            ) : (
                <button
                    type="button"
                    aria-expanded={isAsked}
                    onClick={onAsk}
                    className={cn(
                        nameClass,
                        'min-w-11 cursor-pointer rounded-field text-start underline decoration-line underline-offset-4 outline-none focus-visible:focus-table',
                    )}
                >
                    {label}
                </button>
            )}
            {/* A text can hold marks that turn what stands after it. */}
            <bdi>{message.text}</bdi>
            {isAsked && (
                <TactileButton
                    variant="white"
                    onClick={onHide}
                    className="mb-2 flex px-4"
                >
                    {t('Hide messages from :name', { name })}
                </TactileButton>
            )}
        </div>
    );
}

function HiddenRow({ name, onShow }: { name: string; onShow: () => void }) {
    const id = useId();

    return (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 py-1">
            <span id={id} className="text-small text-ink-soft">
                {t('Messages from :name are hidden', { name })}
            </span>
            <TactileButton
                variant="white"
                aria-describedby={id}
                onClick={onShow}
                className="min-h-11 px-4"
            >
                {t('Show')}
            </TactileButton>
        </div>
    );
}

/** Why nothing is sent or asked. A lost connection also explains a message without an answer. */
function Status({ problem, isLost }: Pick<Chat, 'problem' | 'isLost'>) {
    if (isLost && (problem === null || problem === 'not_sent')) {
        return (
            <p className="flex items-start gap-2 px-3 pt-1.5 text-small">
                <WifiOff aria-hidden className="size-5 shrink-0" />
                {t('Connection lost. Trying again…')}
            </p>
        );
    }

    if (problem === null) {
        return null;
    }

    const text = problemText(problem);

    return problem === 'closed' ? (
        <p className="py-2.5 ps-3 pe-12 text-body">{text}</p>
    ) : (
        <SheetError className="px-3 pt-1.5">{text}</SheetError>
    );
}

function Composer({ chat, statusId }: { chat: Chat; statusId: string }) {
    const { problem, text } = chat;
    const id = useId();
    const isBlocked = isFinal(problem);

    function handleSubmit(event: SubmitEvent) {
        event.preventDefault();
        chat.send();
    }

    return (
        <form onSubmit={handleSubmit} className="shrink-0 p-1.5">
            <div className="flex gap-2">
                <label htmlFor={id} className="sr-only">
                    {t('Write a message')}
                </label>
                <input
                    id={id}
                    type="text"
                    value={text}
                    onChange={({ target }) => chat.write(target.value)}
                    // What was written can still be copied.
                    readOnly={isBlocked}
                    maxLength={MAX_LENGTH}
                    autoComplete="off"
                    enterKeyHint="send"
                    placeholder={t('Write a message')}
                    aria-describedby={problem !== null ? statusId : undefined}
                    className={cn(
                        FIELD,
                        'min-w-0 flex-1 placeholder:text-ink-soft',
                    )}
                />
                {isBlocked ? (
                    <TactileButton
                        onClick={() => window.location.reload()}
                        className="px-4"
                    >
                        {t('Load')}
                    </TactileButton>
                ) : (
                    <TactileButton
                        type="submit"
                        isBusy={chat.isSending}
                        className="px-6"
                    >
                        {t('Send')}
                    </TactileButton>
                )}
            </div>
        </form>
    );
}

function problemText(problem: ChatProblem): string {
    switch (problem) {
        case 'too_fast':
            return t('Wait a moment before you write again.');
        case 'refused':
            return t('This message cannot be sent. Change it and try again.');
        case 'not_sent':
            return t('We do not know if your message was sent.');
        case 'other_player':
            return t(
                'You are now playing as someone else. Load the page again.',
            );
        case 'expired':
            return t(
                'This page has been open too long. Load it again to continue.',
            );
        case 'closed':
            return t('The chat is closed.');
    }
}
