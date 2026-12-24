import { router } from '@inertiajs/react';
import type { HttpResponse, VisitOptions } from '@inertiajs/core';
import { useEffect, useRef, useState } from 'react';
import { reloadIfGated } from '@/lib/gate';
import { PATIENCE } from '@/lib/live';
import type { RouteDefinition } from '@/wayfinder';

export type VisitError =
    | {
          kind:
              | 'offline'
              | 'server'
              | 'expired'
              | 'limited'
              | 'forbidden'
              | 'gone'
              /** There was no answer, so the server may have done it. */
              | 'unconfirmed'
              /** There was no answer, and what the page shows has changed since. */
              | 'outdated';
      }
    /** The messages by field. */
    | { kind: 'rejected'; messages: Record<string, string> };

const KINDS_BY_STATUS: Record<
    number,
    'expired' | 'limited' | 'forbidden' | 'gone'
> = {
    403: 'forbidden',
    404: 'gone',
    419: 'expired',
    429: 'limited',
};

/**
 * Answers an error status, for Inertia's onHttpException: false stops its pop-up. The page says what went wrong, unless
 * the site password is asked for again or the error is a page of its own.
 */
export function answerFailure(
    { status, headers }: Pick<HttpResponse, 'status' | 'headers'>,
    fail: (kind: Exclude<VisitError['kind'], 'rejected'>) => void,
): false | void {
    if (reloadIfGated(status)) {
        return false;
    }

    // An unknown room is a page too.
    if (headers['x-inertia']) {
        return;
    }

    fail(KINDS_BY_STATUS[status] ?? 'server');

    return false;
}

/**
 * Sends one request at a time that leads to a page, and keeps what went wrong. The page stays as it is until then. A
 * request without an answer is given up, never sent again.
 */
export function useVisit() {
    /** The name of the request that is on its way. */
    const [pending, setPending] = useState<string | null>(null);
    const [error, setError] = useState<VisitError | null>(null);
    const isMounted = useRef(false);

    useEffect(() => {
        isMounted.current = true;

        return () => {
            isMounted.current = false;
        };
    }, []);

    function visit(
        name: string,
        route: RouteDefinition<'get' | 'post' | 'patch' | 'delete'>,
        {
            onFail,
            findOut,
            ...options
        }: Pick<VisitOptions, 'data' | 'preserveScroll' | 'onSuccess'> & {
            onFail?: (error: VisitError) => void;
            /** Asks what became of a request without an answer. */
            findOut?: () => Promise<VisitError>;
        } = {},
    ) {
        if (pending !== null) {
            return;
        }

        const fail = (next: VisitError) => {
            setError(next);
            onFail?.(next);
        };

        const giveUp = async () => {
            fail(
                findOut !== undefined && isMounted.current
                    ? await findOut()
                    : { kind: 'unconfirmed' },
            );
            setPending(null);
        };

        let timer: ReturnType<typeof setTimeout>;

        setError(null);
        setPending(name);

        router.visit(route, {
            ...options,
            preserveState: true,
            onCancelToken: ({ cancel }) => {
                timer = setTimeout(cancel, PATIENCE);
            },
            onError: (messages) => fail({ kind: 'rejected', messages }),
            onHttpException: (response) =>
                answerFailure(response, (kind) => fail({ kind })),
            onNetworkError: () => {
                fail({ kind: 'offline' });

                return false;
            },
            onFinish: ({ cancelled }) => {
                clearTimeout(timer);

                if (cancelled) {
                    void giveUp();
                } else {
                    setPending(null);
                }
            },
        });
    }

    return { visit, pending, error, clearError: () => setError(null) };
}
