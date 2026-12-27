import { TactileButton } from '@/components/table/tactile-button';
import type { Chat } from '@/hooks/use-chat';
import { t, tc } from '@/lib/i18n';
import { cn } from '@/lib/utils';

/**
 * Opens and closes the chat of a match, with the number of new messages on its corner. It also tells screen readers what
 * happens while the panel is closed, so it stays on the page.
 *
 * @example
 * {chat && <ChatButton chat={chat} />}
 */
export function ChatButton({
    chat,
    className,
}: {
    chat: Chat;
    className?: string;
}) {
    const { unread, isOpen } = chat;

    return (
        <span
            className={cn('relative inline-flex min-h-11 min-w-11', className)}
        >
            <TactileButton
                ref={chat.buttonRef}
                variant="white"
                aria-expanded={isOpen}
                aria-label={
                    unread > 0
                        ? tc(
                              'Chat, :count new message|Chat, :count new messages',
                              unread,
                          )
                        : undefined
                }
                onClick={chat.toggle}
                className="min-h-11 flex-1 px-3"
            >
                {t('Chat')}
            </TactileButton>
            {unread > 0 && (
                <span
                    aria-hidden
                    className="pointer-events-none absolute -end-1.5 -top-1.5 grid h-5 min-w-5 place-items-center rounded-full border border-white bg-enamel px-1 text-count text-white tabular-nums"
                >
                    {unread}
                </span>
            )}
            {/* The same words are not read twice, so only the first of several new messages is announced. */}
            <span role="status" className="sr-only">
                {announcement(chat)}
            </span>
        </span>
    );
}

function announcement({ unread, isOpen, isLoading }: Chat): string {
    if (isOpen) {
        return isLoading ? t('Loading') : '';
    }

    return unread > 0 ? t('New message in the chat') : '';
}
