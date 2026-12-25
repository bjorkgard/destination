import { router, useHttp } from '@inertiajs/react';
import { useEffect, useRef } from 'react';
import { VisitErrorBanner } from '@/components/game/banner';
import {
    SheetDialog,
    SheetDialogClose,
    SheetDialogContent,
} from '@/components/table/sheet-dialog';
import { TactileButton } from '@/components/table/tactile-button';
import { useVisit } from '@/hooks/use-visit';
import type { VisitError } from '@/hooks/use-visit';
import { isStrayPress } from '@/lib/game';
import { reloadIfGated } from '@/lib/gate';
import { inTime, isLeaveUnknown } from '@/lib/live';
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

type OnLeave = (isLeaving: boolean, isUnknown?: boolean) => void;

/** Asks first, because a person who leaves cannot come back. Opened from the menu, and stays until the server has answered. */
export function LeaveSheet({
    gameId,
    isOpen,
    onClose,
    onCloseAutoFocus,
    onLeave,
}: {
    gameId: string;
    isOpen: boolean;
    onClose: () => void;
    onCloseAutoFocus: (event: Event) => void;
    /** Tells when the person is on the way out, and when that failed. Then it tells whether the server may have done it anyway. */
    onLeave: OnLeave;
}) {
    const { leave, isLeaving, error, clearError } = useLeave(
        gameId,
        onLeave,
        isOpen,
    );

    function handleOpenChange() {
        if (!isLeaving) {
            clearError();
            onClose();
        }
    }

    return (
        <SheetDialog open={isOpen} onOpenChange={handleOpenChange}>
            <SheetDialogContent
                title={t('Leave game')}
                description={t(
                    'Leave this game? A bot takes your seat for good, and you cannot come back.',
                )}
                onCloseAutoFocus={onCloseAutoFocus}
            >
                {error !== null && (
                    <VisitErrorBanner error={error} texts={errors()} />
                )}
                <div className="flex flex-wrap gap-3">
                    <SheetDialogClose asChild>
                        <TactileButton variant="white" isDisabled={isLeaving}>
                            {t('Stay')}
                        </TactileButton>
                    </SheetDialogClose>
                    <TactileButton
                        variant="red"
                        isBusy={isLeaving}
                        onClick={leave}
                    >
                        {isLeaving ? t('Leaving…') : t('Leave game')}
                    </TactileButton>
                </div>
            </SheetDialogContent>
        </SheetDialog>
    );
}

function useLeave(gameId: string, onLeave: OnLeave, isAsked: boolean) {
    const { visit, pending, error, clearError } = useVisit();
    const position = useHttp({});
    /** The button that leaves can appear right under the pointer. */
    const askedAt = useRef(-Infinity);

    useEffect(() => {
        if (isAsked) {
            askedAt.current = performance.now();
        }
    }, [isAsked]);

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

    return { leave, isLeaving: pending !== null, error, clearError };
}
