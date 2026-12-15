import {
    Bot,
    Check,
    Flag,
    History,
    TriangleAlert,
    WifiOff,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { ComponentProps } from 'react';
import { Banner, BannerButton } from '@/components/game/banner';
import { GameButton } from '@/components/game/controls';
import { NewGameLink } from '@/components/game/players';
import { describeEvent, hasTurnLeft, isWaiting, recapEvent } from '@/lib/game';
import type { Banners, Failure, Notice } from '@/lib/live';
import type { GameData, GameMap, Rules } from '@/types/game';

export const BANNER_ACTION_ID = 'banner-action';

/**
 * One line above the board. Only the most urgent shows: an error, a lost connection, a seat that a bot has, a notice, the
 * end, the last round, and else what the others did.
 */
export function Recap({
    game,
    map,
    rules,
    banners: { failure, notice },
    isLost,
    isAsking,
    isTakingBack,
    isShowingResults,
    onRetry,
    onAskNow,
    onTakeBack,
    onDismiss,
    onShowLog,
    onShowResults,
}: {
    game: GameData;
    map: GameMap;
    rules: Rules;
    banners: Banners;
    isLost: boolean;
    isAsking: boolean;
    isTakingBack: boolean;
    isShowingResults: boolean;
    onRetry: (action: number) => void;
    onAskNow: () => void;
    onTakeBack: () => void;
    onDismiss: () => void;
    onShowLog: () => void;
    onShowResults: () => void;
}) {
    const isOver = game.results !== null;

    if (failure !== null) {
        return (
            <FailureBanner
                key={failure.kind}
                failure={failure}
                isRoom={game.isRoom}
                onRetry={onRetry}
                onTakeBack={onTakeBack}
            />
        );
    }

    if (isLost) {
        return (
            <Banner
                key="lost"
                tone="warning"
                icon={WifiOff}
                action={
                    <ActionButton isBusy={isAsking} onClick={onAskNow}>
                        Try now
                    </ActionButton>
                }
            >
                Connection lost. Trying again…
            </Banner>
        );
    }

    if (game.seats[game.view.seat].heldByBot && !isOver) {
        return (
            <Banner
                key="held"
                tone="warning"
                icon={Bot}
                action={
                    <ActionButton
                        variant="default"
                        isBusy={isTakingBack}
                        onClick={onTakeBack}
                    >
                        Take back my seat
                    </ActionButton>
                }
            >
                You missed two turns. A bot is playing for you.
            </Banner>
        );
    }

    if (notice !== null) {
        const [Icon, text] = NOTICES[notice];

        return (
            <Banner
                key={notice}
                tone="warning"
                icon={Icon}
                action={<ActionButton onClick={onDismiss}>OK</ActionButton>}
            >
                {text}
            </Banner>
        );
    }

    if (game.isRoom && isOver && !isShowingResults) {
        return (
            <Banner
                key="over"
                tone="warning"
                icon={Flag}
                isAlert={false}
                action={
                    <ActionButton variant="default" onClick={onShowResults}>
                        Show results
                    </ActionButton>
                }
            >
                The game is over.
            </Banner>
        );
    }

    if (game.view.turnsLeft !== null && !isOver) {
        return (
            <Banner key="last" tone="warning" icon={Flag} isAlert={false}>
                {`Last round. ${lastTurnText(game)}`}
            </Banner>
        );
    }

    const event = recapEvent(game.events, game.view.seat);
    const listedCount = game.events.filter(
        (candidate) => describeEvent(candidate, game, map, rules) !== null,
    ).length;

    return (
        <div className="flex h-11 items-center gap-2 bg-white ps-4 text-sm short:h-auto short:min-h-11">
            <p className="min-w-0 flex-1 truncate">
                {event === undefined
                    ? 'Nothing has happened yet.'
                    : describeEvent(event, game, map, rules)}
            </p>
            {event !== undefined && (
                <GameButton
                    variant="ghost"
                    onClick={onShowLog}
                    className="shrink-0 text-sm focus-visible:ring-offset-0 focus-visible:ring-inset"
                >
                    {`See all (${listedCount})`}
                </GameButton>
            )}
        </div>
    );
}

const NOTICES: Record<Notice, [LucideIcon, string]> = {
    outdated: [History, 'The game had moved on. This is the latest position.'],
    missed_turn: [
        History,
        'Time ran out, so a bot finished your turn. If you miss the next one, a bot takes your seat.',
    ],
    kept_trips: [History, 'Time ran out, so you kept trips A and B.'],
    taken_back: [
        Check,
        'Your seat is yours again. You play from your next turn.',
    ],
};

function lastTurnText(game: GameData): string {
    if (!isWaiting(game)) {
        return 'This is your last turn.';
    }

    // While a bot finishes the own turn, no turn is left after it.
    return game.view.activeSeat !== game.view.seat && hasTurnLeft(game.view)
        ? 'You have one turn left.'
        : 'You have no more turns.';
}

function FailureBanner({
    failure,
    isRoom,
    onRetry,
    onTakeBack,
}: {
    failure: Failure;
    isRoom: boolean;
    onRetry: (action: number) => void;
    onTakeBack: () => void;
}) {
    const load = (
        <ActionButton onClick={() => window.location.reload()}>
            Load
        </ActionButton>
    );

    switch (failure.kind) {
        case 'offline':
            return (
                <Banner
                    tone="danger"
                    icon={WifiOff}
                    action={
                        <ActionButton onClick={() => onRetry(failure.action)}>
                            Try again
                        </ActionButton>
                    }
                >
                    No connection. We could not confirm your move.
                </Banner>
            );
        case 'server':
            return (
                <Banner
                    tone="danger"
                    icon={TriangleAlert}
                    action={
                        <ActionButton onClick={() => onRetry(failure.action)}>
                            Try again
                        </ActionButton>
                    }
                >
                    Something went wrong. Your move was not made.
                </Banner>
            );
        case 'take_back_unconfirmed':
            return (
                <Banner
                    tone="danger"
                    icon={WifiOff}
                    action={
                        <ActionButton onClick={onTakeBack}>
                            Try again
                        </ActionButton>
                    }
                >
                    No connection. We could not confirm that you took back your
                    seat.
                </Banner>
            );
        case 'take_back_offline':
        case 'take_back_server':
            return (
                <Banner
                    tone="danger"
                    icon={
                        failure.kind === 'take_back_offline'
                            ? WifiOff
                            : TriangleAlert
                    }
                    action={
                        <ActionButton onClick={onTakeBack}>
                            Try again
                        </ActionButton>
                    }
                >
                    {failure.kind === 'take_back_offline'
                        ? 'No connection. A bot still has your seat.'
                        : 'Something went wrong. A bot still has your seat.'}
                </Banner>
            );
        case 'rejected':
            return (
                <Banner tone="danger" icon={TriangleAlert} action={load}>
                    That move is not possible. Load the latest position.
                </Banner>
            );
        case 'expired':
            return (
                <Banner tone="danger" icon={TriangleAlert} action={load}>
                    This page has been open too long. Load it again to continue.
                </Banner>
            );
        case 'not_found':
            return (
                <Banner
                    tone="danger"
                    icon={TriangleAlert}
                    action={
                        <NewGameLink id={BANNER_ACTION_ID} isRoom={isRoom}>
                            New game
                        </NewGameLink>
                    }
                >
                    This game cannot be opened in this browser.
                </Banner>
            );
    }
}

/** It has an ID, because the page moves the focus to it after a failure. */
function ActionButton(props: ComponentProps<typeof BannerButton>) {
    return <BannerButton id={BANNER_ACTION_ID} {...props} />;
}
