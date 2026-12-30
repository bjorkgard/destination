import { router, useHttp } from '@inertiajs/react';
import { useEffect, useRef } from 'react';
import { VisitErrorBanner } from '@/components/game/banner';
import { TactileButton } from '@/components/table/tactile-button';
import { useVisit } from '@/hooks/use-visit';
import type { VisitError } from '@/hooks/use-visit';
import { isStrayPress } from '@/lib/game';
import { reloadIfGated } from '@/lib/gate';
import { t } from '@/lib/i18n';
import { inTime } from '@/lib/live';
import { destroy } from '@/routes/four-fevers/matches/seat';
import { show } from '@/routes/four-fevers/matches/state';
import { create } from '@/routes/four-fevers/rooms';
import type { Match } from '../types';

const errors = () => ({
    offline: t('No connection. You are still in the match. Try again.'),
    server: t('Something went wrong. You are still in the match. Try again.'),
    unconfirmed: t(
        'No connection. We could not confirm that you left. Try again.',
    ),
});

/** Asks first. The person keeps the seat and can come back, but a bot plays it until then. */
export function LeaveMatch({
    match,
    onClose,
}: {
    match: Match;
    onClose: () => void;
}) {
    const { visit, pending, error } = useVisit();
    const position = useHttp<Record<string, never>, Match>({});
    /** The button that leaves can appear right under the pointer. */
    const askedAt = useRef(-Infinity);

    useEffect(() => {
        askedAt.current = performance.now();
    }, []);

    function leave() {
        if (isStrayPress(performance.now(), askedAt.current)) {
            return;
        }

        visit('leave', destroy(match.id), {
            findOut: findOutSeat,
            onFail: ({ kind }) => {
                if (kind === 'gone') {
                    router.visit(create());
                }
            },
        });
    }

    /** After no answer: whoever has left has a bot on the seat. */
    async function findOutSeat(): Promise<VisitError> {
        const latest = await inTime<Match>((onCancelToken) =>
            position
                .get(show.url(match.id), {
                    onCancelToken,
                    onHttpException: ({ status }) => {
                        reloadIfGated(status);
                    },
                })
                .catch(() => null),
        );

        if (latest === null) {
            return { kind: 'unconfirmed' };
        }

        return {
            kind: latest.seats[latest.seat].heldByBot ? 'gone' : 'offline',
        };
    }

    return (
        <>
            {error !== null && error.kind !== 'gone' && (
                <VisitErrorBanner error={error} texts={errors()} />
            )}
            <p>
                {t(
                    'A bot plays for you. You can come back with the same link. If the bot still has your seat at the end, the match does not count as a win for you.',
                )}
            </p>
            <div className="flex flex-wrap gap-3">
                <TactileButton
                    variant="white"
                    isDisabled={pending !== null}
                    onClick={onClose}
                >
                    {t('Stay')}
                </TactileButton>
                <TactileButton
                    variant="red"
                    isBusy={pending !== null}
                    onClick={leave}
                >
                    {pending !== null ? t('Leaving…') : t('Leave the match')}
                </TactileButton>
            </div>
        </>
    );
}
