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
import type { Failure } from '@/lib/live';
import type { Message } from '../../lib/table-moment';
import { MESSAGE_ACTION_ID, TableMessage } from './message';

const { buttons } = vi.hoisted(() => ({
    buttons: [] as { children?: ReactNode; onClick?: () => void }[],
}));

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

vi.mock('@inertiajs/react', async () => {
    const { createElement: element } = await import('react');

    return {
        Link: ({
            href,
            id,
            children,
        }: {
            href: { url: string };
            id: string;
            children: ReactNode;
        }) => element('a', { href: href.url, id }, children),
        router: {},
        usePage: () => ({ url: '/', props: {} }),
    };
});

const handlers = {
    onRetry: vi.fn(),
    onCheck: vi.fn(),
    onAskNow: vi.fn(),
    onTakeBack: vi.fn(),
    onDismiss: vi.fn(),
    onShowResults: vi.fn(),
};

function render(message: Message, more: object = {}): string {
    buttons.length = 0;

    return renderToStaticMarkup(
        createElement(TableMessage, {
            message,
            isRoom: true,
            isAsking: false,
            isTakingBack: false,
            ...handlers,
            ...more,
        }),
    );
}

const failed = (failure: Failure): Message => ({ kind: 'failure', failure });

beforeAll(() =>
    setLocaleFrom({ locale: 'en', translations: { locale: 'en', texts: {} } }),
);

beforeEach(() => {
    vi.clearAllMocks();
    vi.unstubAllGlobals();
});

describe('a message', () => {
    it.each<[string, Message, string, keyof typeof handlers, unknown[]]>([
        [
            'No connection. We could not confirm your move.',
            failed({ kind: 'offline', action: 3 }),
            'Check the table',
            'onCheck',
            [],
        ],
        [
            'Something went wrong. Your move was not made.',
            failed({ kind: 'server', action: 3 }),
            'Try again',
            'onRetry',
            [3],
        ],
        [
            'No connection. We could not confirm that you took back your seat.',
            failed({ kind: 'take_back_unconfirmed' }),
            'Try again',
            'onTakeBack',
            [],
        ],
        [
            'No connection. A bot still has your seat.',
            failed({ kind: 'take_back_offline' }),
            'Try again',
            'onTakeBack',
            [],
        ],
        [
            'Something went wrong. A bot still has your seat.',
            failed({ kind: 'take_back_server' }),
            'Try again',
            'onTakeBack',
            [],
        ],
        [
            'Connection lost. Trying again…',
            { kind: 'lost' },
            'Try now',
            'onAskNow',
            [],
        ],
        [
            'You missed two turns. A bot is playing for you.',
            { kind: 'seat_held' },
            'Take back my seat',
            'onTakeBack',
            [],
        ],
        [
            'The game had moved on. This is the latest position.',
            { kind: 'notice', notice: 'outdated' },
            'OK',
            'onDismiss',
            [],
        ],
        [
            'Time ran out, so a bot finished your turn. If you miss the next one, a bot takes your seat.',
            { kind: 'notice', notice: 'missed_turn' },
            'OK',
            'onDismiss',
            [],
        ],
        [
            'Time ran out, so you kept trips A and B.',
            { kind: 'notice', notice: 'kept_trips' },
            'OK',
            'onDismiss',
            [],
        ],
        [
            'Your seat is yours again. You play from your next turn.',
            { kind: 'notice', notice: 'taken_back' },
            'OK',
            'onDismiss',
            [],
        ],
        [
            'The game is over.',
            { kind: 'over' },
            'Show results',
            'onShowResults',
            [],
        ],
    ])(
        'says "%s" and has one button',
        (text, message, label, handler, args) => {
            const html = render(message);

            expect(html).toContain(text);
            expect(html).toContain('data-lamp="message"');
            expect(html).toContain(`id="${MESSAGE_ACTION_ID}"`);
            expect(buttons.map(({ children }) => children)).toEqual([label]);

            buttons[0].onClick!();

            const called = Object.entries(handlers).filter(
                ([, each]) => each.mock.calls.length > 0,
            );

            expect(called.map(([name]) => name)).toEqual([handler]);
            expect(handlers[handler].mock.calls).toEqual([args]);
        },
    );

    it.each([
        ['rejected', 'That move is not possible. Load the latest position.'],
        [
            'expired',
            'This page has been open too long. Load it again to continue.',
        ],
    ] as const)('loads the page again after "%s"', (kind, text) => {
        const reload = vi.fn();
        vi.stubGlobal('window', { location: { reload } });

        expect(render(failed({ kind }))).toContain(text);
        expect(buttons[0].children).toBe('Load');

        buttons[0].onClick!();

        expect(reload).toHaveBeenCalledOnce();
    });

    it('leads to a new game when this one cannot be opened', () => {
        const html = render(failed({ kind: 'not_found' }));

        expect(html).toContain('This game cannot be opened in this browser.');
        expect(html).toMatch(
            new RegExp(`<a href="[^"]+" id="${MESSAGE_ACTION_ID}"`),
        );
    });

    it('is an alert, but not at the end of the game', () => {
        expect(render({ kind: 'lost' })).toContain('role="alert"');
        expect(render({ kind: 'over' })).not.toContain('role="alert"');
    });

    it('does not ask twice while it asks', () => {
        const offline = failed({ kind: 'offline', action: 3 });

        expect(render(offline, { isAsking: true })).toContain('aria-disabled');
        expect(render({ kind: 'lost' }, { isAsking: true })).toContain(
            'aria-disabled',
        );
        expect(render({ kind: 'seat_held' }, { isTakingBack: true })).toContain(
            'aria-disabled',
        );
    });
});
