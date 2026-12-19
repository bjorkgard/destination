import { router, useHttp } from '@inertiajs/react';
import { useEffect, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { VisitErrorBanner } from '@/components/game/banner';
import { GameButton, focusRing } from '@/components/game/controls';
import { useVisit } from '@/hooks/use-visit';
import type { VisitError } from '@/hooks/use-visit';
import { isStrayPress } from '@/lib/game';
import { reloadIfGated } from '@/lib/gate';
import { inTime, isLeaveUnknown } from '@/lib/live';
import { cn } from '@/lib/utils';
import { destroy } from '@/routes/destination-goteborg/matches/seat';
import { show } from '@/routes/destination-goteborg/matches/state';
import { create } from '@/routes/destination-goteborg/rooms';
import { t } from '@/lib/i18n';

const errors = () => ({
    offline: t('No connection. You are still in the game. Try again.'),
    server: t('Something went wrong. You are still in the game. Try again.'),
    unconfirmed: t(
        'No connection. We could not confirm that you left. Try again.',
    ),
    gone: t('You have left the game.'),
});

/** Asks in place, because a person who leaves cannot come back. */
export function LeaveGame({
    gameId,
    onLeave,
}: {
    gameId: string;
    /** Tells when the person is on the way out, and when that failed. Then it tells whether the server may have done it anyway. */
    onLeave: (isLeaving: boolean, isUnknown?: boolean) => void;
}) {
    const [question, setQuestion] = useState<'asked' | 'answered' | null>(null);

    return question === 'asked' ? (
        <LeaveQuestion
            gameId={gameId}
            onLeave={onLeave}
            onStay={() => setQuestion('answered')}
        />
    ) : (
        <GameButton
            variant="ghost"
            // Back to where the question was asked from.
            autoFocus={question === 'answered'}
            onClick={() => setQuestion('asked')}
            className="-ms-2 px-2 text-game-danger hover:text-game-danger"
        >
            {t('Leave game')}
        </GameButton>
    );
}

function LeaveQuestion({
    gameId,
    onLeave,
    onStay,
}: {
    gameId: string;
    onLeave: (isLeaving: boolean, isUnknown?: boolean) => void;
    onStay: () => void;
}) {
    const { visit, pending, error } = useVisit();
    const position = useHttp({});
    const container = useRef<HTMLDivElement>(null);
    const text = useRef<HTMLParagraphElement>(null);
    /** The button that leaves can appear right under the pointer. */
    const askedAt = useRef(-Infinity);
    const isLeaving = pending !== null;

    useEffect(() => {
        askedAt.current = performance.now();
        text.current?.focus();
        container.current?.scrollIntoView({ block: 'nearest' });
    }, []);

    useEffect(() => {
        container.current?.scrollIntoView({ block: 'nearest' });
    }, [error]);

    function leave() {
        if (isStrayPress(performance.now(), askedAt.current)) {
            return;
        }

        onLeave(true);
        visit('leave', destroy(gameId), {
            findOut: findOutSeat,
            onFail: (error) => {
                if (error.kind === 'gone') {
                    router.visit(create());
                } else {
                    onLeave(false, isLeaveUnknown(error));
                }
            },
        });
    }

    /** The server answers 404 to a person who has left. */
    async function findOutSeat(): Promise<VisitError> {
        let hasLeft = false;
        const answer = await inTime((onCancelToken) =>
            position
                .get(show.url(gameId), {
                    onCancelToken,
                    onHttpException: ({ status }) => {
                        reloadIfGated(status);
                        hasLeft = status === 404;
                    },
                })
                .catch(() => null),
        );

        if (hasLeft) {
            return { kind: 'gone' };
        }

        return { kind: answer === null ? 'unconfirmed' : 'offline' };
    }

    function handleEscape(event: KeyboardEvent) {
        if (event.key === 'Escape' && !isLeaving) {
            onStay();
        }
    }

    return (
        <div
            ref={container}
            onKeyDown={handleEscape}
            className="flex scroll-mb-4 flex-col gap-2"
        >
            <p
                ref={text}
                id="leave-question"
                tabIndex={-1}
                className={cn('rounded-sm', focusRing)}
            >
                {t(
                    'Leave this game? A bot takes your seat for good, and you cannot come back.',
                )}
            </p>
            {error !== null && (
                <VisitErrorBanner error={error} texts={errors()} />
            )}
            <div className="grid grid-cols-2 gap-2 max-[20rem]:grid-cols-1">
                <GameButton
                    variant="destructive"
                    aria-describedby="leave-question"
                    isBusy={isLeaving}
                    onClick={leave}
                    className="dark:focus-visible:ring-ring"
                >
                    {isLeaving ? t('Leaving…') : t('Leave game')}
                </GameButton>
                <GameButton
                    variant="outline"
                    isDisabled={isLeaving}
                    onClick={onStay}
                >
                    {t('Stay')}
                </GameButton>
            </div>
        </div>
    );
}
