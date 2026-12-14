import { Flag, History, TriangleAlert, WifiOff } from 'lucide-react';
import { Banner } from '@/components/game/banner';
import { GameButton } from '@/components/game/controls';
import { NewGameLink } from '@/components/game/players';
import { describeEvent, recapEvent } from '@/lib/game';
import type { GameData, GameMap, Rules } from '@/types/game';

export const BANNER_ACTION_ID = 'banner-action';

/** What the person must know about the move they sent last. */
export type Notice =
    | { kind: 'offline' | 'server'; action: number }
    | { kind: 'rejected' | 'expired' | 'not_found' | 'outdated' };

/** One line above the board: an error, else that the game had moved on, else the last round, else what the bots did. */
export function Recap({
    game,
    map,
    rules,
    notice,
    onRetry,
    onDismiss,
    onShowLog,
}: {
    game: GameData;
    map: GameMap;
    rules: Rules;
    notice: Notice | null;
    onRetry: (action: number) => void;
    onDismiss: () => void;
    onShowLog: () => void;
}) {
    if (notice !== null) {
        return (
            <NoticeBanner
                notice={notice}
                onRetry={onRetry}
                onDismiss={onDismiss}
            />
        );
    }

    if (game.view.turnsLeft !== null && game.results === null) {
        return (
            <Banner tone="warning" icon={Flag} isAlert={false}>
                Last round. This is your last turn.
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

function NoticeBanner({
    notice,
    onRetry,
    onDismiss,
}: {
    notice: Notice;
    onRetry: (action: number) => void;
    onDismiss: () => void;
}) {
    const reload = () => window.location.reload();

    switch (notice.kind) {
        case 'offline':
            return (
                <Banner
                    tone="danger"
                    icon={WifiOff}
                    action={button('Try again', () => onRetry(notice.action))}
                >
                    No connection. We could not confirm your move.
                </Banner>
            );
        case 'server':
            return (
                <Banner
                    tone="danger"
                    icon={TriangleAlert}
                    action={button('Try again', () => onRetry(notice.action))}
                >
                    Something went wrong. Your move was not made.
                </Banner>
            );
        case 'rejected':
            return (
                <Banner
                    tone="danger"
                    icon={TriangleAlert}
                    action={button('Load', reload)}
                >
                    That move is not possible. Load the latest position.
                </Banner>
            );
        case 'expired':
            return (
                <Banner
                    tone="danger"
                    icon={TriangleAlert}
                    action={button('Load', reload)}
                >
                    This page has been open too long. Load it again to continue.
                </Banner>
            );
        case 'not_found':
            return (
                <Banner
                    tone="danger"
                    icon={TriangleAlert}
                    action={
                        <NewGameLink id={BANNER_ACTION_ID}>
                            New game
                        </NewGameLink>
                    }
                >
                    This game cannot be opened in this browser.
                </Banner>
            );
        case 'outdated':
            return (
                <Banner
                    tone="warning"
                    icon={History}
                    action={button('OK', onDismiss)}
                >
                    The game had moved on. This is the latest position.
                </Banner>
            );
    }
}

function button(label: string, onClick: () => void) {
    return (
        <GameButton
            id={BANNER_ACTION_ID}
            variant="outline"
            onClick={onClick}
            className="my-1 shrink-0 text-sm"
        >
            {label}
        </GameButton>
    );
}
