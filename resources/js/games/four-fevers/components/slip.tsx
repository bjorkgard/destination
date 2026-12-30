import { Bot, CloudOff, History, TriangleAlert } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { ReactNode, Ref } from 'react';
import { TactileButton } from '@/components/table/tactile-button';
import type { TactileButtonProps } from '@/components/table/tactile-button';
import { t } from '@/lib/i18n';
import { lobby } from '@/routes';
import type { Slip as SlipKind } from '../lib/moment';
import { isFinal } from '../use-match';
import type { Message } from '../use-match';
import { PickedSlip } from './slip-choices';
import type { ChoiceProps } from './slip-choices';
import { IsLockedContext, SlipPaper } from './slip-frame';
import type { Sender } from './slip-frame';
import {
    DiscardSlip,
    BeginSlip,
    EpidemicSlip,
    ForecastSlip,
    LossSlip,
    OverSlip,
    PauseSlip,
    QuestionSlip,
    SpreadSlip,
    WaitingSlip,
} from './slip-pauses';
import type { PauseProps } from './slip-pauses';
import { TimeContext } from './time';

/** The page moves the focus to the button after a failure. */
export const MESSAGE_ACTION_ID = 'message-action';

export type MessageHandlers = {
    onTryAgain: () => void;
    onCheck: () => void;
    onDismiss: () => void;
    /** Only in a room: asks for the position now, while the connection is lost. */
    onAskNow?: () => void;
    isAsking?: boolean;
    /** Only in a room: takes the seat back from the bot. */
    onTakeSeat?: () => void;
    isTakingSeat?: boolean;
};

type SlipProps = Omit<ChoiceProps, 'sender'> &
    Omit<PauseProps, 'sender' | 'onPick'> &
    Sender &
    MessageHandlers & {
        ref?: Ref<HTMLDivElement>;
        kind: SlipKind | null;
        picked: Parameters<typeof PickedSlip>[0]['picked'] | null;
        message: Message | null;
        /** The seconds left of the person's own clock, or of the one that the slip waits for. */
        time?: number | null;
        onDiscard: () => void;
        onShowResult: () => void;
        /** Puts away the slip about the match that begins. */
        onBegin?: () => void;
    };

/** The one slip of the table: every choice, every pause and every failure lies here. Nothing without any of them. */
export function Slip({
    ref,
    kind,
    message,
    sending,
    onSend,
    onTryAgain,
    onCheck,
    onDismiss,
    onAskNow,
    isAsking,
    onTakeSeat,
    isTakingSeat,
    time = null,
    ...props
}: SlipProps) {
    const content = contentOf(kind, {
        ...props,
        sender: { sending, onSend },
    });

    return content === null && message === null ? null : (
        <SlipPaper ref={ref} isTall={kind === 'actions' || kind === 'begin'}>
            {message !== null && (
                <TableMessage
                    message={message}
                    onTryAgain={onTryAgain}
                    onCheck={onCheck}
                    onDismiss={onDismiss}
                    onAskNow={onAskNow}
                    isAsking={isAsking}
                    onTakeSeat={onTakeSeat}
                    isTakingSeat={isTakingSeat}
                />
            )}
            <IsLockedContext value={isFinal(message)}>
                <TimeContext value={time}>{content}</TimeContext>
            </IsLockedContext>
        </SlipPaper>
    );
}

function contentOf(
    kind: SlipKind | null,
    {
        picked,
        onDiscard,
        onShowResult,
        onBegin,
        ...props
    }: ChoiceProps &
        Omit<PauseProps, 'onPick'> &
        Pick<SlipProps, 'picked' | 'onDiscard' | 'onShowResult' | 'onBegin'>,
): ReactNode {
    switch (kind) {
        case null:
            return null;
        case 'question':
            return <QuestionSlip {...props} />;
        case 'forecast':
            return <ForecastSlip onOpenSheet={props.onOpenSheet} />;
        case 'discard':
            return <DiscardSlip {...props} onDiscard={onDiscard} />;
        case 'epidemic':
            return <EpidemicSlip {...props} />;
        case 'spread':
            return <SpreadSlip {...props} />;
        case 'pause':
            return <PauseSlip {...props} />;
        case 'waiting':
            return <WaitingSlip {...props} />;
        case 'begin':
            return <BeginSlip {...props} onBegin={onBegin} />;
        case 'loss':
            return <LossSlip {...props} onShowResult={onShowResult} />;
        case 'over':
            return <OverSlip onShowResult={onShowResult} />;
        default:
            return picked === null ? null : (
                <PickedSlip picked={picked} {...props} />
            );
    }
}

/** What went wrong, with the way on. It is the top part of what is open: the slip, or the sheet that lies above it. */
export function TableMessage({
    message,
    ...handlers
}: MessageHandlers & { message: Message }) {
    const { icon: Icon, text, action } = messageOf(message, handlers);

    return (
        <div
            // Another message is a new alert.
            key={text}
            // What a note tells has been read out with the news.
            role={typeof message === 'object' ? undefined : 'alert'}
            data-lamp="message"
            className="flex shrink-0 flex-wrap items-center gap-2 border-line p-2 not-last:border-b"
        >
            <Icon aria-hidden className="size-5 shrink-0" />
            <p className="min-w-32 flex-1">{text}</p>
            {action}
        </div>
    );
}

function messageOf(
    message: Message,
    {
        onTryAgain,
        onCheck,
        onDismiss,
        onAskNow,
        isAsking,
        onTakeSeat,
        isTakingSeat,
    }: MessageHandlers,
): { icon: LucideIcon; text: string; action: ReactNode } {
    const dismiss = <Action onClick={onDismiss}>{t('OK')}</Action>;

    if (typeof message === 'object') {
        return { icon: History, text: message.note, action: dismiss };
    }

    switch (message) {
        case 'not_sent':
            return {
                icon: CloudOff,
                text: t('Your move did not arrive.'),
                action: <Action onClick={onTryAgain}>{t('Try again')}</Action>,
            };
        case 'failed':
            return {
                icon: TriangleAlert,
                text: t('Something went wrong. Your move was not made.'),
                action: <Action onClick={onTryAgain}>{t('Try again')}</Action>,
            };
        case 'unconfirmed':
            return {
                icon: CloudOff,
                text: t('No connection. We could not confirm your move.'),
                action: (
                    <Action onClick={onCheck}>{t('Check the table')}</Action>
                ),
            };
        case 'rejected':
            return {
                icon: TriangleAlert,
                text: t('That move is not possible now.'),
                action: dismiss,
            };
        case 'moved_on':
            return {
                icon: History,
                text: t('The match had moved on. This is the latest position.'),
                action: dismiss,
            };
        case 'too_late':
            return {
                icon: History,
                text: t('The answer came too late.'),
                action: dismiss,
            };
        case 'lost':
            return {
                icon: CloudOff,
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
                text: t(
                    'A bot plays for you. If it still has your seat at the end, the match does not count as a win for you.',
                ),
                action: (
                    <Action
                        variant="blue"
                        isBusy={isTakingSeat}
                        onClick={onTakeSeat}
                    >
                        {t('Take back my seat')}
                    </Action>
                ),
            };
        case 'expired':
            return {
                icon: TriangleAlert,
                text: t(
                    'This page has been open too long. Load it again to continue.',
                ),
                action: (
                    <Action onClick={() => window.location.reload()}>
                        {t('Load')}
                    </Action>
                ),
            };
        case 'not_found':
            return {
                icon: TriangleAlert,
                text: t('This match cannot be opened any more.'),
                action: <Action href={lobby()}>{t('Lobby')}</Action>,
            };
    }
}

function Action(props: TactileButtonProps) {
    return (
        <TactileButton
            id={MESSAGE_ACTION_ID}
            variant="white"
            {...props}
            className="ms-auto min-h-11 px-3 py-1.5"
        />
    );
}
