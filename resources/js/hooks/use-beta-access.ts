import { router } from '@inertiajs/react';
import type { Page, UseHttpSubmitOptions } from '@inertiajs/core';
import { useSyncExternalStore } from 'react';
import { reloadIfGated } from '@/lib/gate';
import { t } from '@/lib/i18n';
import { inTime } from '@/lib/live';

/** The page whose list the answers are weighed against. */
export const USERS_PAGE = 'admin/users';

/** How long "Saved" shows, in milliseconds. */
const SAVED_TIME = 4000;

/** What became of a request. "unknown" is one that the server may have done. */
export type Answer = 'saved' | 'refused' | 'gone' | 'unknown';

export type Outcome = { id: number; name: string; answer: Answer };

export type AccessRow = {
    status: 'saving' | Answer | null;
    /** The value of the last press, shown while it is being saved. */
    wanted: boolean;
    /** When the last answer came. Every time here is a count of events, so nothing happens at the same time. */
    answeredAt: number;
    /** What the server last confirmed, shown over the value of an older list. */
    confirmed: { value: boolean; at: number } | null;
    /** Whether the list was fetched after an unknown answer, but never came. */
    hasListFailed: boolean;
};

type BetaAccessState = {
    rows: Record<number, AccessRow>;
    /** Whether the page must fetch its list again. */
    needsList: boolean;
    /** Whether any visit is on its way. A new one would cancel it. */
    isVisiting: boolean;
};

type Press = {
    id: number;
    name: string;
    wanted: boolean;
    /** Sends the request, as the submit of useHttp does. */
    submit: (options: UseHttpSubmitOptions) => Promise<unknown>;
};

/**
 * Beta access as the admin changes it, one request at a time per user. Kept outside React, so that a second press in the
 * same frame sees the first, and an answer that comes after the page has changed still counts when Back brings it back.
 */
export function createBetaAccess(
    reload: () => void = () => window.location.reload(),
) {
    let state: BetaAccessState = {
        rows: {},
        needsList: false,
        isVisiting: false,
    };
    let clock = 0;
    let neededAt = 0;
    /** The ID of the signed-in user, null for a guest, and undefined until the first page tells. */
    let userId: number | null | undefined;
    /** Goes up when the user changes, so that an answer to a press by the one before is known by its number. */
    let session = 0;
    /** When each visit on its way was sent. */
    const visits = new Map<string, number>();
    const listeners = new Set<() => void>();
    const outcomeListeners = new Set<(outcome: Outcome) => void>();

    const set = (next: Partial<BetaAccessState>) => {
        state = { ...state, ...next };
        listeners.forEach((listener) => listener());
    };

    const setRow = (id: number, next: Partial<AccessRow>) =>
        set({
            rows: { ...state.rows, [id]: { ...state.rows[id], ...next } },
        });

    /** Changes the rows of these users, or of all. */
    const changeRows = (
        ids: number[] | null,
        change: (row: AccessRow) => AccessRow,
    ) =>
        Object.fromEntries(
            Object.entries(state.rows).map(([id, row]) => [
                id,
                ids === null || ids.includes(Number(id)) ? change(row) : row,
            ]),
        );

    const needList = () => {
        neededAt = ++clock;
        set({ needsList: true });
    };

    const settle = ({ id, name, wanted }: Press, answer: Answer) => {
        const at = ++clock;

        setRow(id, {
            status: answer,
            answeredAt: at,
            ...(answer === 'saved' && { confirmed: { value: wanted, at } }),
        });

        if (answer === 'saved') {
            setTimeout(() => {
                const row = state.rows[id];

                if (row?.status === 'saved' && row.answeredAt === at) {
                    setRow(id, { status: null });
                }
            }, SAVED_TIME);
        } else if (answer !== 'refused') {
            needList();
        }

        outcomeListeners.forEach((listener) => listener({ id, name, answer }));
    };

    return {
        getState: () => state,
        subscribe: (listener: () => void) => {
            listeners.add(listener);

            return () => {
                listeners.delete(listener);
            };
        },
        onOutcome: (listener: (outcome: Outcome) => void) => {
            outcomeListeners.add(listener);

            return () => {
                outcomeListeners.delete(listener);
            };
        },
        press: (press: Press) => {
            const earlier = state.rows[press.id];

            if (earlier?.status === 'saving') {
                return;
            }

            setRow(press.id, {
                status: 'saving',
                wanted: press.wanted,
                answeredAt: 0,
                confirmed: earlier?.confirmed ?? null,
                hasListFailed: false,
            });

            const pressedIn = session;

            void inTime((onCancelToken) =>
                ask(press.submit, onCancelToken, () => {
                    if (session === pressedIn) {
                        reload();
                    }
                }),
            ).then((answer) => {
                // The page that is loaded again starts from nothing, and so does the next user.
                if (answer !== 'reloading' && session === pressedIn) {
                    settle(press, answer ?? 'unknown');
                }
            });
        },
        needList,
        /** Forgets everything when this is another user than before, or none. Visits on their way are still followed. */
        userSeen: (id: number | null) => {
            if (userId !== undefined && userId !== id) {
                session++;
                set({ rows: {}, needsList: false });
            }

            userId = id;
        },
        /** Tells whether the list must be fetched, once. The caller then fetches it. */
        takeNeed: (): boolean => {
            const isNeeded = state.needsList;

            if (isNeeded) {
                set({ needsList: false });
            }

            return isNeeded;
        },
        visitStarted: (id: string) => {
            visits.set(id, ++clock);
            set({ isVisiting: true });
        },
        /** The list replaces only what was known before it was asked for, about the users who are in it. */
        listArrived: (id: string, userIds: number[]) => {
            const askedAt = visits.get(id) ?? 0;

            // Still on its way until it ends, but nothing waits for its list any more. One that was stopped has ended already.
            if (visits.has(id)) {
                visits.set(id, 0);
            }

            set({
                needsList: state.needsList && neededAt > askedAt,
                rows: changeRows(userIds, (row) => ({
                    ...row,
                    confirmed:
                        row.confirmed !== null && row.confirmed.at < askedAt
                            ? null
                            : row.confirmed,
                    status:
                        (row.status === 'unknown' || row.status === 'gone') &&
                        row.answeredAt < askedAt
                            ? null
                            : row.status,
                })),
            });
        },
        visitEnded: (id: string) => {
            const askedAt = visits.get(id) ?? 0;

            visits.delete(id);
            set({
                isVisiting: visits.size > 0,
                rows: changeRows(null, (row) =>
                    row.status === 'unknown' && row.answeredAt < askedAt
                        ? { ...row, hasListFailed: true }
                        : row,
                ),
            });
        },
    };
}

async function ask(
    submit: Press['submit'],
    onCancelToken: UseHttpSubmitOptions['onCancelToken'],
    reload: () => void,
): Promise<Answer | 'reloading'> {
    let answer: Answer | 'reloading' = 'unknown';

    try {
        await submit({
            onCancelToken,
            onSuccess: (_, { status }) => {
                // Any other good answer is a page that the request was sent on to.
                if (status === 204) {
                    answer = 'saved';
                }
            },
            onError: () => {
                answer = 'refused';
            },
            onHttpException: ({ status }) => {
                if (reloadIfGated(status, reload)) {
                    answer = 'reloading';
                } else if (status === 419) {
                    // The form token ran out. A new page brings a new one.
                    reload();
                    answer = 'reloading';
                } else if (status === 403) {
                    answer = 'refused';
                } else if (status === 404) {
                    answer = 'gone';
                }
            },
        });
    } catch {
        // useHttp also throws what it has told above. What it did not tell stays unknown.
    }

    return answer;
}

/** The value that a row shows, given the one in the list. */
export function shownAccess(
    row: AccessRow | undefined,
    listed: boolean,
): boolean {
    return row?.status === 'saving'
        ? row.wanted
        : (row?.confirmed?.value ?? listed);
}

export function outcomeText(answer: Answer, name: string): string {
    switch (answer) {
        case 'saved':
            return t('Saved');
        case 'refused':
            return t('Could not change beta access for :name. Try again.', {
                name,
            });
        case 'gone':
            return t('This account no longer exists.');
        case 'unknown':
            return t('We do not know if beta access for :name was changed.', {
                name,
            });
    }
}

/** The one that the page uses. It lives as long as the document. */
export const betaAccess = createBetaAccess();

const listArrived = (page: Page | undefined, visitId: string | undefined) => {
    if (page?.component === USERS_PAGE && visitId !== undefined) {
        const users = page.props.users as { id: number }[];

        betaAccess.listArrived(
            visitId,
            users.map(({ id }) => id),
        );
    }
};

// Here and not in the page, which is not there yet when a visit to it starts or Back brings it back.
router.on('start', ({ detail }) => betaAccess.visitStarted(detail.visit.id));
router.on('beforeUpdate', ({ detail }) =>
    betaAccess.userSeen(detail.page.props.auth.user?.id ?? null),
);
router.on('success', ({ detail }) => listArrived(detail.page, detail.visitId));
router.on('error', ({ detail }) => listArrived(detail.page, detail.visitId));
router.on('finish', ({ detail }) => betaAccess.visitEnded(detail.visit.id));
router.on('navigate', ({ detail }) => {
    if (detail.type === 'history' && detail.page.component === USERS_PAGE) {
        betaAccess.needList();
    }
});

export function useBetaAccess(): BetaAccessState {
    return useSyncExternalStore(
        betaAccess.subscribe,
        betaAccess.getState,
        betaAccess.getState,
    );
}
