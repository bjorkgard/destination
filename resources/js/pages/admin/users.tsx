import { Head, Link, useHttp, usePage } from '@inertiajs/react';
import { Check, CircleAlert } from 'lucide-react';
import { useEffect, useEffectEvent, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import {
    PAGE_HEADING_ID,
    focusPageHeading,
} from '@/components/rooms/page-heading';
import { SHELL_COLUMN } from '@/components/shell/platform-bar';
import { PaperPanel } from '@/components/table/paper-panel';
import { TactileButton } from '@/components/table/tactile-button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Spinner } from '@/components/ui/spinner';
import { useAnnouncements } from '@/hooks/use-announcements';
import { useArrival } from '@/hooks/use-arrival';
import {
    USERS_PAGE,
    betaAccess,
    outcomeText,
    shownAccess,
    useBetaAccess,
} from '@/hooks/use-beta-access';
import type { AccessRow, Outcome } from '@/hooks/use-beta-access';
import { useFocusFallback } from '@/hooks/use-focus-fallback';
import { useVisit } from '@/hooks/use-visit';
import type { VisitError } from '@/hooks/use-visit';
import { countText, createdDay } from '@/lib/admin-users';
import { t, tc } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { index } from '@/routes/admin/users';
import { update } from '@/routes/admin/users/beta-access';
import type { User } from '@/types';
import type { RouteDefinition } from '@/wayfinder';

const SEARCH_ID = 'user-search';

type ListedUser = {
    id: number;
    handle: string | null;
    email: string;
    isVerified: boolean;
    role: User['role'];
    hasBetaAccess: boolean;
    gamesPlayed: number;
    createdAt: string | null;
};

type UsersProps = {
    users: ListedUser[];
    pagination: {
        total: number;
        page: number;
        lastPage: number;
        previousUrl: string | null;
        nextUrl: string | null;
    };
    search: string;
};

/** A ledger of every account, where an admin finds a player and gives them beta access or takes it away. */
export default function Users({ users, pagination, search }: UsersProps) {
    const { url, props } = usePage();
    const { rows, needsList, isVisiting } = useBetaAccess();
    const { visit, pending, error } = useVisit();
    /** The same list once more. Apart from the others, so that a search never waits for it. */
    const refetch = useVisit();
    const http = useHttp({ has_beta_access: false });
    const [text, setText] = useState(search);
    /** An account that turned out to be gone, to name it here once its row is gone too. */
    const [goneId, setGoneId] = useState<number | null>(null);
    const { announcements, announce } = useAnnouncements();
    const focusFallback = useFocusFallback(PAGE_HEADING_ID);
    const adminId = props.auth.user?.id ?? null;
    const searchError = props.errors.search;
    const hasFailed =
        (error !== null && error.kind !== 'rejected') || refetch.error !== null;

    useArrival(focusPageHeading);

    // Before the first press, so that the store can tell when the user has changed.
    useEffect(() => betaAccess.userSeen(adminId), [adminId]);

    const handleOutcome = useEffectEvent(({ id, name, answer }: Outcome) => {
        announce(outcomeText(answer, name));
        setGoneId(answer === 'gone' ? id : null);
    });

    useEffect(
        () => betaAccess.onOutcome((outcome) => handleOutcome(outcome)),
        [],
    );

    // The browser can also bring back the whole page as it was, without a visit.
    useEffect(() => {
        const handleShow = (event: PageTransitionEvent) => {
            if (event.persisted) {
                betaAccess.needList();
            }
        };

        window.addEventListener('pageshow', handleShow);

        return () => window.removeEventListener('pageshow', handleShow);
    }, []);

    const fetchList = useEffectEvent(() => {
        if (betaAccess.takeNeed()) {
            refetch.visit(
                'refetch',
                { url, method: 'get' },
                { preserveScroll: true, onFail: handleFailure },
            );
        }
    });
    // A visit cancels the one before it, so this waits for a search, and for a link to another page.
    const mustFetch = needsList && !isVisiting && refetch.pending === null;

    useEffect(() => {
        if (mustFetch) {
            fetchList();
        }
    }, [mustFetch]);

    function handleFailure(failure: VisitError) {
        if (failure.kind === 'rejected') {
            document.getElementById(SEARCH_ID)?.focus();
        } else {
            announce(t('Could not fetch the list. Try again.'));
        }
    }

    function showList(name: string, route: RouteDefinition<'get'>) {
        refetch.clearError();
        visit(name, route, {
            onSuccess: (page) => {
                // Without a session or the site password, another page answers.
                if (page.component !== USERS_PAGE) {
                    return;
                }

                const next = page.props as unknown as UsersProps;
                const field = document.getElementById(
                    SEARCH_ID,
                ) as HTMLInputElement | null;

                // Someone who has typed on since the visit began is left to it.
                if (field?.value === text) {
                    setText(next.search);
                    focusPageHeading();
                }

                setGoneId(null);
                announce(countText(next.pagination.total, next.search));
            },
            onFail: handleFailure,
        });
    }

    function handleSearch(event: FormEvent) {
        event.preventDefault();

        const wanted = text.trim();

        showList(
            'search',
            index(wanted === '' ? undefined : { query: { search: wanted } }),
        );
    }

    function handlePress(user: ListedUser, wanted: boolean) {
        betaAccess.press({
            id: user.id,
            name: nameOf(user),
            wanted,
            submit: (options) => {
                http.transform(() => ({ has_beta_access: wanted }));

                return http.submit(update(user.id), options);
            },
        });
    }

    return (
        <div className={cn(SHELL_COLUMN, 'py-6 sm:py-10')} {...focusFallback}>
            <Head title={t('Users')} />
            <PaperPanel className="flex flex-col gap-6 p-4 sm:p-6">
                <h1
                    id={PAGE_HEADING_ID}
                    tabIndex={-1}
                    className="self-start rounded-sheet text-title outline-none focus-visible:focus-table"
                >
                    {t('Users')}
                </h1>

                <div className="flex flex-col gap-2">
                    <form
                        role="search"
                        onSubmit={handleSearch}
                        className="flex flex-wrap items-end gap-3"
                    >
                        <div className="flex max-w-md min-w-0 grow basis-64 flex-col gap-2">
                            <Label htmlFor={SEARCH_ID} className="text-label">
                                {t('Search by handle or email')}
                            </Label>
                            <Input
                                id={SEARCH_ID}
                                name="search"
                                value={text}
                                onChange={(event) =>
                                    setText(event.target.value)
                                }
                                enterKeyHint="search"
                                autoComplete="off"
                                autoCapitalize="none"
                                spellCheck={false}
                                aria-invalid={
                                    searchError !== undefined || undefined
                                }
                                aria-describedby={
                                    searchError === undefined
                                        ? undefined
                                        : `${SEARCH_ID}-error`
                                }
                                className="h-12 text-body shadow-none aria-invalid:border-2 aria-invalid:border-danger-text md:text-body"
                            />
                        </div>
                        <TactileButton
                            type="submit"
                            isBusy={pending === 'search'}
                        >
                            {t('Search')}
                        </TactileButton>
                        {search !== '' && (
                            <TactileButton
                                variant="white"
                                isBusy={pending === 'clear'}
                                onClick={() => showList('clear', index())}
                            >
                                {t('Clear search')}
                            </TactileButton>
                        )}
                    </form>
                    {searchError !== undefined && (
                        <Problem id={`${SEARCH_ID}-error`}>
                            {searchError}
                        </Problem>
                    )}
                    {hasFailed && (
                        <Problem>
                            {t('Could not fetch the list. Try again.')}
                        </Problem>
                    )}
                    {goneId !== null &&
                        !users.some(({ id }) => id === goneId) && (
                            <Problem>
                                {t('This account no longer exists.')}
                            </Problem>
                        )}
                </div>

                <p className="text-body wrap-anywhere">
                    {countText(pagination.total, search)}
                </p>

                {users.length > 0 && (
                    <Ledger
                        users={users}
                        rows={rows}
                        isFetching={needsList || isVisiting}
                        onPress={handlePress}
                    />
                )}

                {pagination.lastPage > 1 && (
                    <nav
                        aria-label={t('Pages')}
                        className="flex flex-wrap items-center justify-between gap-x-4"
                    >
                        <PageLink url={pagination.previousUrl} onGo={showList}>
                            {t('Previous')}
                        </PageLink>
                        <p className="text-small tabular-nums">
                            {t('Page :page of :last', {
                                page: pagination.page,
                                last: pagination.lastPage,
                            })}
                        </p>
                        <PageLink url={pagination.nextUrl} onGo={showList}>
                            {t('Next')}
                        </PageLink>
                    </nav>
                )}
            </PaperPanel>

            {/* Always here, or the first text would not be read. */}
            <div role="status" aria-atomic={false} className="sr-only">
                {announcements.map(({ id, text: spoken }) => (
                    <p key={id}>{spoken}</p>
                ))}
            </div>
        </div>
    );
}

function nameOf({ handle, email }: ListedUser): string {
    return handle ?? email;
}

/** One table at every width. The roles are written out, because the narrow layout takes them from the elements. */
function Ledger({
    users,
    rows,
    isFetching,
    onPress,
}: {
    users: ListedUser[];
    rows: Record<number, AccessRow>;
    isFetching: boolean;
    onPress: (user: ListedUser, wanted: boolean) => void;
}) {
    const heading = 'py-2 text-start align-bottom text-label md:pe-4';

    return (
        <table role="table" className="w-full max-md:block">
            <thead role="rowgroup" className="max-md:sr-only">
                <tr role="row">
                    <th role="columnheader" scope="col" className={heading}>
                        {t('Player')}
                    </th>
                    <th role="columnheader" scope="col" className={heading}>
                        {t('Beta access')}
                    </th>
                    <th role="columnheader" scope="col" className={heading}>
                        {t('Role')}
                    </th>
                    <th
                        role="columnheader"
                        scope="col"
                        className={cn(heading, 'text-end')}
                    >
                        {t('Games played')}
                    </th>
                    <th
                        role="columnheader"
                        scope="col"
                        className={cn(heading, 'md:pe-0')}
                    >
                        {t('Created')}
                    </th>
                </tr>
            </thead>
            <tbody role="rowgroup" className="max-md:block">
                {users.map((user) => (
                    <UserRow
                        key={user.id}
                        user={user}
                        row={rows[user.id]}
                        isFetching={isFetching}
                        onPress={(wanted) => onPress(user, wanted)}
                    />
                ))}
            </tbody>
        </table>
    );
}

function UserRow({
    user,
    row,
    isFetching,
    onPress,
}: {
    user: ListedUser;
    row: AccessRow | undefined;
    isFetching: boolean;
    onPress: (wanted: boolean) => void;
}) {
    const name = nameOf(user);
    const created = user.createdAt === null ? null : createdDay(user.createdAt);
    const separator =
        "max-md:before:mx-1.5 max-md:before:content-['·'] md:pe-4";

    return (
        <tr
            role="row"
            className="relative border-t border-line hover:bg-sheet-soft max-md:grid max-md:grid-cols-[auto_auto_1fr] max-md:pb-1 md:h-12"
        >
            <th
                role="rowheader"
                scope="row"
                className="min-w-0 text-start font-normal max-md:col-span-full md:py-1 md:pe-4"
            >
                {/* On a phone the checkbox stands to the right of this line, which is as high as its label. */}
                <span
                    className={cn(
                        'block text-label wrap-anywhere max-md:flex max-md:min-h-11 max-md:items-center max-md:pe-24',
                        user.handle === null && 'text-ink-soft',
                    )}
                >
                    {user.handle ?? t('No handle yet')}
                </span>
                <span className="block text-small wrap-anywhere text-ink-soft">
                    {user.email}
                </span>
                {!user.isVerified && (
                    <span className="block text-small text-ink-soft">
                        {t('Email not verified')}
                    </span>
                )}
            </th>
            <td
                role="cell"
                className="max-md:order-last max-md:col-span-full md:pe-4"
            >
                <div className="flex min-h-11 items-center gap-2 md:w-68 lg:w-96">
                    <label className="flex min-h-11 min-w-11 shrink-0 cursor-pointer items-center justify-center gap-2 max-md:absolute max-md:end-0 max-md:top-0 max-md:px-2 md:-ms-3">
                        <span className="text-small md:hidden">
                            {t('Beta')}
                        </span>
                        <Checkbox
                            checked={shownAccess(row, user.hasBetaAccess)}
                            onCheckedChange={(checked) =>
                                onPress(checked === true)
                            }
                            aria-label={t('Beta access for :name', { name })}
                            aria-busy={row?.status === 'saving'}
                            className="size-5"
                        />
                    </label>
                    <AccessStatus row={row} isFetching={isFetching} />
                </div>
            </td>
            <td role="cell" className="text-small md:pe-4">
                {user.role === 'admin' ? t('Admin') : t('Player')}
            </td>
            <td
                role="cell"
                className={cn(separator, 'text-small tabular-nums md:text-end')}
            >
                <span className="max-md:hidden">{user.gamesPlayed}</span>
                <span className="md:hidden">
                    {tc(':count game|:count games', user.gamesPlayed)}
                </span>
            </td>
            <td role="cell" className={cn(separator, 'text-small md:pe-0')}>
                {created !== null && (
                    <time dateTime={created.iso} className="whitespace-nowrap">
                        {created.text}
                    </time>
                )}
            </td>
        </tr>
    );
}

/** Short, since the row already names the player. The live region says the whole sentence. */
const rowTexts = () => ({
    refused: t('Not changed. Try again.'),
    unknown: t('Not known if changed.'),
    gone: t('This account no longer exists.'),
});

/** What became of the last press, in the place that every row keeps free for it, so that no row ever moves. */
function AccessStatus({
    row,
    isFetching,
}: {
    row: AccessRow | undefined;
    isFetching: boolean;
}) {
    if (row === undefined || row.status === null) {
        return null;
    }

    if (row.status === 'saving') {
        return <Spinner role={undefined} aria-label={undefined} aria-hidden />;
    }

    if (row.status === 'saved') {
        return (
            <span className="flex items-center gap-1.5 text-small text-success">
                <Check className="size-4 shrink-0" aria-hidden />
                {t('Saved')}
            </span>
        );
    }

    return (
        <>
            <Problem>{rowTexts()[row.status]}</Problem>
            {row.status === 'unknown' && row.hasListFailed && (
                <TactileButton
                    variant="white"
                    isBusy={isFetching}
                    onClick={betaAccess.needList}
                    className="min-h-11 shrink-0 px-5 py-1"
                >
                    {t('Try again')}
                </TactileButton>
            )}
        </>
    );
}

function Problem({ id, children }: { id?: string; children: ReactNode }) {
    return (
        <p
            id={id}
            className="flex min-w-0 items-center gap-1.5 text-small text-danger-text"
        >
            <CircleAlert className="size-4 shrink-0" aria-hidden />
            <span className="min-w-0 wrap-anywhere">{children}</span>
        </p>
    );
}

/** A link that shows the page through the same request as a search. Without an address it is plain text. */
function PageLink({
    url,
    onGo,
    children,
}: {
    url: string | null;
    onGo: (name: string, route: RouteDefinition<'get'>) => void;
    children: ReactNode;
}) {
    const box = 'inline-flex min-h-11 min-w-11 items-center text-label';

    if (url === null) {
        return <span className={cn(box, 'text-ink-soft')}>{children}</span>;
    }

    return (
        <Link
            href={url}
            // Only for a plain press, so that a new tab still opens as usual.
            onBefore={() => {
                onGo('page', { url, method: 'get' });

                return false;
            }}
            className={cn(
                box,
                'rounded-sheet text-link underline-offset-4 hover:underline focus-visible:focus-table',
            )}
        >
            {children}
        </Link>
    );
}
