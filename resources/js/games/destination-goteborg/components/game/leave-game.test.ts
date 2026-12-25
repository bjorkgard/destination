import { createElement } from 'react';
import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
    beforeAll,
    beforeEach,
    describe,
    expect,
    it,
    vi,
} from 'vite-plus/test';
import type { TactileButtonProps } from '@/components/table/tactile-button';
import { setLocaleFrom } from '@/lib/i18n';
import type { useVisit, VisitError } from '@/hooks/use-visit';
import { LeaveSheet } from './leave-game';

type Visit = ReturnType<typeof useVisit>;

const { fake, buttons, dialog } = vi.hoisted(() => ({
    fake: {
        visit: vi.fn(),
        clearError: vi.fn(),
        pending: null as string | null,
        error: null as VisitError | null,
        router: { visit: vi.fn() },
        /** What the server answers to the question whether the seat is still there. */
        status: null as number | null,
    },
    buttons: [] as { children?: ReactNode; onClick?: () => void }[],
    dialog: { onOpenChange: null as ((isOpen: boolean) => void) | null },
}));

vi.mock('@/hooks/use-visit', () => ({ useVisit: () => fake }));

vi.mock('@/lib/gate', () => ({ reloadIfGated: () => false }));

vi.mock('@inertiajs/react', () => ({
    Link: () => null,
    router: fake.router,
    useHttp: () => ({
        get: (
            _: string,
            {
                onHttpException,
            }: { onHttpException: (answer: { status: number }) => void },
        ) => {
            if (fake.status === null) {
                return Promise.reject(new Error('offline'));
            }

            if (fake.status === 200) {
                return Promise.resolve({});
            }

            onHttpException({ status: fake.status });

            return Promise.reject(new Error(String(fake.status)));
        },
    }),
}));

vi.mock('@radix-ui/react-dialog', async (importOriginal) => {
    const actual =
        await importOriginal<typeof import('@radix-ui/react-dialog')>();

    return {
        ...actual,
        Portal: ({ children }: { children: ReactNode }) => children,
        Root: (props: Parameters<typeof actual.Root>[0]) => {
            dialog.onOpenChange = props.onOpenChange!;

            return createElement(actual.Root, props);
        },
    };
});

vi.mock('@/components/table/tactile-button', async (importOriginal) => {
    const actual =
        await importOriginal<
            typeof import('@/components/table/tactile-button')
        >();

    return {
        ...actual,
        TactileButton: (props: TactileButtonProps) => {
            buttons.push(props as (typeof buttons)[number]);

            return createElement(actual.TactileButton, props);
        },
    };
});

const onLeave = vi.fn();
const onClose = vi.fn();

function render(): string {
    buttons.length = 0;

    return renderToStaticMarkup(
        createElement(LeaveSheet, {
            gameId: 'game',
            isOpen: true,
            onClose,
            onCloseAutoFocus: () => {},
            onLeave,
        }),
    );
}

/** Presses the button that leaves, and answers what the request was given. */
function leave(): NonNullable<Parameters<Visit['visit']>[2]> {
    render();
    buttons.find(({ children }) => children === 'Leave game')!.onClick!();

    return fake.visit.mock.calls[0][2];
}

beforeAll(() =>
    setLocaleFrom({ locale: 'en', translations: { locale: 'en', texts: {} } }),
);

beforeEach(() => {
    vi.clearAllMocks();
    Object.assign(fake, { pending: null, error: null, status: null });
});

describe('the question', () => {
    it('says what leaving means, and stays come first', () => {
        const html = render();

        expect(html).toContain(
            'Leave this game? A bot takes your seat for good, and you cannot come back.',
        );
        expect(buttons.map(({ children }) => children)).toEqual([
            'Stay',
            'Leave game',
        ]);
    });

    it('closes without a request, and not while one is on its way', () => {
        render();
        dialog.onOpenChange!(false);

        expect(onClose).toHaveBeenCalledOnce();
        expect(fake.visit).not.toHaveBeenCalled();

        fake.pending = 'leave';

        expect(render()).toContain('Leaving…');
        dialog.onOpenChange!(false);

        expect(onClose).toHaveBeenCalledOnce();
    });

    it('stays open and says why it failed', () => {
        fake.error = { kind: 'unconfirmed' };

        expect(render()).toContain(
            'No connection. We could not confirm that you left. Try again.',
        );
    });
});

describe('leaving', () => {
    it('tells that you are on the way out', () => {
        leave();

        expect(onLeave.mock.calls).toEqual([[true]]);
    });

    it.each<['offline' | 'unconfirmed', boolean]>([
        ['offline', false],
        ['unconfirmed', true],
    ])('tells after "%s" whether you may have left', (kind, isUnknown) => {
        leave().onFail!({ kind });

        expect(onLeave).toHaveBeenLastCalledWith(false, isUnknown);
    });

    it('goes to a new room when you had left', () => {
        leave().onFail!({ kind: 'gone' });

        expect(fake.router.visit).toHaveBeenCalledOnce();
        expect(onLeave).toHaveBeenCalledOnce();
    });

    it.each([
        ['you have left', 404, 'gone'],
        ['you are still here', 200, 'offline'],
        ['there is no answer', null, 'unconfirmed'],
    ])('finds out after a lost answer that %s', async (_, status, kind) => {
        const { findOut } = leave();
        fake.status = status;

        expect(await findOut!()).toEqual({ kind });
    });
});
