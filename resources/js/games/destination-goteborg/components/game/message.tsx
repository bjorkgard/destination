import {
    Bot,
    Check,
    Flag,
    History,
    TriangleAlert,
    WifiOff,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { TactileButton } from '@/components/table/tactile-button';
import type { TactileButtonProps } from '@/components/table/tactile-button';
import { t } from '@/lib/i18n';
import type { Failure, Notice } from '@/lib/live';
import { cn } from '@/lib/utils';
import type { Message } from '../../lib/table-moment';
import { newGameHref } from './table-menu';

/** The page moves the focus to the button after a failure. */
export const MESSAGE_ACTION_ID = 'message-action';

type Handlers = {
    /** Sends a move again that the server did not make. */
    onRetry: (action: number) => void;
    /** Fetches the position after a move without an answer. Never sends the move, which may have been made. */
    onCheck: () => void;
    onAskNow: () => void;
    onTakeBack: () => void;
    onDismiss: () => void;
    onShowResults: () => void;
};

type Knowledge = Handlers & {
    isRoom: boolean;
    /** The position is being fetched. */
    isAsking: boolean;
    isTakingBack: boolean;
};

type Content = {
    icon: LucideIcon;
    text: string;
    action: ReactNode;
    isFailure?: boolean;
};

/**
 * What went wrong or was missed, with the way on. It lies where the slip lies, on the same paper, so that it can also be
 * the top part of an open slip.
 */
export function TableMessage({
    message,
    className,
    ...knowledge
}: Knowledge & { message: Message; className?: string }) {
    const {
        icon: Icon,
        text,
        action,
        isFailure,
    } = contentOf(message, knowledge);

    return (
        <div
            // Another message is a new alert.
            key={text}
            role={message.kind === 'over' ? undefined : 'alert'}
            data-lamp="message"
            className={cn(
                'flex flex-wrap items-center gap-x-3 gap-y-2 rounded-sheet bg-card-stock p-2 text-key shadow-above [--focus-gap:var(--color-card-stock)] table-tablet-low:px-4 table-tablet-low:py-3 table-tablet:px-4 table-tablet:py-3 table-wide:px-4 table-wide:py-3',
                className,
            )}
        >
            <Icon
                aria-hidden
                className={cn(
                    'size-5 shrink-0',
                    isFailure && 'text-enamel-red',
                )}
            />
            <p className="min-w-40 flex-1 text-small wrap-break-word">{text}</p>
            {action}
        </div>
    );
}

function contentOf(message: Message, knowledge: Knowledge): Content {
    const { isAsking, isTakingBack, onAskNow, onTakeBack } = knowledge;

    switch (message.kind) {
        case 'failure':
            return failureContent(message.failure, knowledge);
        case 'lost':
            return {
                icon: WifiOff,
                text: t('Connection lost. Trying again…'),
                action: (
                    <Action isBusy={isAsking} onClick={onAskNow}>
                        {t('Try now')}
                    </Action>
                ),
            };
        case 'seat_held':
            return {
                icon: Bot,
                text: t('You missed two turns. A bot is playing for you.'),
                action: (
                    <Action
                        variant="blue"
                        isBusy={isTakingBack}
                        onClick={onTakeBack}
                    >
                        {t('Take back my seat')}
                    </Action>
                ),
            };
        case 'notice':
            return {
                ...noticeContent(message.notice),
                action: (
                    <Action onClick={knowledge.onDismiss}>{t('OK')}</Action>
                ),
            };
        case 'over':
            return {
                icon: Flag,
                text: t('The game is over.'),
                action: (
                    <Action variant="blue" onClick={knowledge.onShowResults}>
                        {t('Show results')}
                    </Action>
                ),
            };
    }
}

export function noticeContent(notice: Notice): Pick<Content, 'icon' | 'text'> {
    switch (notice) {
        case 'outdated':
            return {
                icon: History,
                text: t('The game had moved on. This is the latest position.'),
            };
        case 'missed_turn':
            return {
                icon: History,
                text: t(
                    'Time ran out, so a bot finished your turn. If you miss the next one, a bot takes your seat.',
                ),
            };
        case 'kept_trips':
            return {
                icon: History,
                text: t('Time ran out, so you kept trips A and B.'),
            };
        case 'taken_back':
            return {
                icon: Check,
                text: t(
                    'Your seat is yours again. You play from your next turn.',
                ),
            };
    }
}

function failureContent(
    failure: Failure,
    { isRoom, isAsking, isTakingBack, onRetry, onCheck, onTakeBack }: Knowledge,
): Content {
    const load = (
        <Action onClick={() => window.location.reload()}>{t('Load')}</Action>
    );
    const takeBack = (
        <Action isBusy={isTakingBack} onClick={onTakeBack}>
            {t('Try again')}
        </Action>
    );

    switch (failure.kind) {
        case 'offline':
            return {
                isFailure: true,
                icon: WifiOff,
                text: t('No connection. We could not confirm your move.'),
                action: (
                    <Action isBusy={isAsking} onClick={onCheck}>
                        {t('Check the table')}
                    </Action>
                ),
            };
        case 'server':
            return {
                isFailure: true,
                icon: TriangleAlert,
                text: t('Something went wrong. Your move was not made.'),
                action: (
                    <Action onClick={() => onRetry(failure.action)}>
                        {t('Try again')}
                    </Action>
                ),
            };
        case 'take_back_unconfirmed':
            return {
                isFailure: true,
                icon: WifiOff,
                text: t(
                    'No connection. We could not confirm that you took back your seat.',
                ),
                action: takeBack,
            };
        case 'take_back_offline':
            return {
                isFailure: true,
                icon: WifiOff,
                text: t('No connection. A bot still has your seat.'),
                action: takeBack,
            };
        case 'take_back_server':
            return {
                isFailure: true,
                icon: TriangleAlert,
                text: t('Something went wrong. A bot still has your seat.'),
                action: takeBack,
            };
        case 'rejected':
            return {
                isFailure: true,
                icon: TriangleAlert,
                text: t('That move is not possible. Load the latest position.'),
                action: load,
            };
        case 'expired':
            return {
                isFailure: true,
                icon: TriangleAlert,
                text: t(
                    'This page has been open too long. Load it again to continue.',
                ),
                action: load,
            };
        case 'not_found':
            return {
                isFailure: true,
                icon: TriangleAlert,
                text: t('This game cannot be opened in this browser.'),
                action: (
                    <Action href={newGameHref(isRoom)}>{t('New game')}</Action>
                ),
            };
    }
}

function Action(props: TactileButtonProps) {
    return (
        <TactileButton
            id={MESSAGE_ACTION_ID}
            variant="white"
            {...props}
            className="ms-auto"
        />
    );
}
