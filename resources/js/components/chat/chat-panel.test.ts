import { createElement } from 'react';
import type { KeyboardEvent, ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, beforeEach, expect, it, vi } from 'vite-plus/test';
import type { PaperPanelProps } from '@/components/table/paper-panel';
import type { TactileButtonProps } from '@/components/table/tactile-button';
import type { Chat } from '@/hooks/use-chat';
import { setLocaleFrom } from '@/lib/i18n';
import { ChatButton } from './chat-button';
import { ChatPanel } from './chat-panel';

const { pressed, panel } = vi.hoisted(() => ({
    /** Every plate that was drawn, by its text. */
    pressed: {} as Record<string, () => void>,
    panel: {} as { onKeyDown: (event: unknown) => void },
}));

vi.mock('@/components/table/tactile-button', async (importOriginal) => {
    const actual =
        await importOriginal<
            typeof import('@/components/table/tactile-button')
        >();

    return {
        ...actual,
        TactileButton: (props: TactileButtonProps) => {
            pressed[props.children as string] = props.onClick as () => void;

            return createElement(actual.TactileButton, props);
        },
    };
});

vi.mock('@/components/table/paper-panel', async (importOriginal) => {
    const actual =
        await importOriginal<typeof import('@/components/table/paper-panel')>();

    return {
        PaperPanel: (props: PaperPanelProps) => {
            panel.onKeyDown = props.onKeyDown as typeof panel.onKeyDown;

            return createElement(actual.PaperPanel, props);
        },
    };
});

beforeAll(() =>
    setLocaleFrom({ locale: 'en', translations: { locale: 'en', texts: {} } }),
);

beforeEach(() => {
    vi.clearAllMocks();
});

const focusButton = vi.fn();

function chatWith(changes: Partial<Chat> = {}): Chat {
    return {
        seats: [
            { seat: 0, name: 'Anna', color: 'white' },
            { seat: 1, name: 'Bo', color: 'peachpuff' },
        ],
        ownSeat: 0,
        messages: [
            { id: 1, seat: 0, text: 'Mine' },
            { id: 2, seat: 1, text: 'See https://example.test <b>now</b>' },
        ],
        hiddenSeats: [],
        unread: 0,
        text: '',
        problem: null,
        isOpen: true,
        isLoading: false,
        isLost: false,
        isSending: false,
        isTyping: false,
        buttonRef: {
            current: { focus: focusButton } as unknown as HTMLButtonElement,
        },
        toggle: vi.fn(),
        close: vi.fn(),
        write: vi.fn(),
        send: vi.fn(),
        hide: vi.fn(),
        show: vi.fn(),
        ...changes,
    };
}

const draw = (node: ReactNode) => renderToStaticMarkup(node);
const drawPanel = (changes?: Partial<Chat>) =>
    draw(createElement(ChatPanel, { chat: chatWith(changes) }));
const drawButton = (changes?: Partial<Chat>) =>
    draw(createElement(ChatButton, { chat: chatWith(changes) }));

/** What a screen reader is told by itself. */
const status = (html: string) =>
    html.match(/<(\w+)[^>]*role="status"[^>]*>(.*?)<\/\1>/s)![2];
/** The opening tag of the field. */
const field = (html: string) => html.match(/<input[^>]*>/)![0];

it.each([
    [0, null, ''],
    [1, 'Chat, 1 new message', '>1<'],
    [2, 'Chat, 2 new messages', '>2<'],
])('names the button with %i new messages', (unread, name, badge) => {
    const html = drawButton({ unread, isOpen: false });

    expect(html).toContain('>Chat<');
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain(badge);

    if (name === null) {
        expect(html).not.toContain('aria-label');
    } else {
        expect(html).toContain(`aria-label="${name}"`);
    }
});

it('tells of the first new message without its text, and only while the chat is closed', () => {
    const first = status(drawButton({ unread: 1, isOpen: false }));

    expect(first).toBe('New message in the chat');
    // The same words are not read again, so the next message is not announced.
    expect(status(drawButton({ unread: 2, isOpen: false }))).toBe(first);
    expect(status(drawButton({ unread: 0, isOpen: false }))).toBe('');
    expect(status(drawButton({ unread: 1, isOpen: true }))).toBe('');
});

it('draws nothing in the panel while it is closed', () => {
    const html = drawPanel({ isOpen: false });

    expect(html).toContain('hidden=""');
    expect(html).not.toContain('Mine');
});

it('is a named part of the page and not a dialog, with a log and a named field', () => {
    const html = drawPanel();
    const [, headingId] = html.match(/<h2[^>]*id="([^"]+)"[^>]*>Chat<\/h2>/)!;

    expect(html).toContain('role="region"');
    expect(html).toContain(`aria-labelledby="${headingId}"`);
    expect(html).not.toContain('dialog');
    expect(html).toMatch(/<h2[^>]*tabindex="-1"/);
    expect(html).toContain('role="log"');
    expect(html).toContain('aria-label="Messages"');

    const [, fieldId] = field(html).match(/\sid="([^"]+)"/)!;

    expect(html).toMatch(
        new RegExp(`<label[^>]*for="${fieldId}"[^>]*>Write a message</label>`),
    );
    expect(field(html)).toContain('maxLength="300"');
    expect(html).toContain('>Close</span>');
});

it('shows plain text, and lets you press the names of others only', () => {
    const html = drawPanel();

    expect(html).toContain('See https://example.test &lt;b&gt;now&lt;/b&gt;');
    expect(html).not.toContain('<a');
    expect(html).toMatch(
        /<button[^>]*aria-expanded="false"[^>]*>.*?Bo<\/bdi><\/button>/,
    );
    expect(html).not.toMatch(/Anna<\/bdi><\/button>/);
    expect(html).toContain('background-color:peachpuff');
});

it('keeps the direction of a text and of a name to themselves', () => {
    const html = drawPanel({
        messages: [{ id: 1, seat: 1, text: '\u202Eabc' }],
    });

    expect(html).toContain('<bdi>\u202Eabc</bdi>');
    expect(html).toContain('<bdi>Bo</bdi>');
});

it('announces that it loads, and the field can be used', () => {
    const changes = { isLoading: true, messages: [], text: 'Hi' };
    const html = drawPanel(changes);

    expect(status(drawButton(changes))).toBe('Loading');
    expect(html).toContain('aria-busy="true"');
    expect(html).not.toContain('No messages yet');
    expect(field(html)).toContain('value="Hi"');
    expect(field(html)).not.toContain('readOnly');
});

it('says who can read while there are no messages', () => {
    expect(drawPanel({ messages: [] })).toContain(
        'No messages yet. Only the players in this match can read them.',
    );
});

it('waits with the button while a message is sent, and keeps the text', () => {
    const html = drawPanel({ isSending: true, text: 'Hi' });

    expect(html).toMatch(/<button[^>]*type="submit"[^>]*aria-disabled="true"/);
    expect(field(html)).toContain('value="Hi"');
});

it.each([
    ['too_fast', 'Wait a moment before you write again.'],
    ['not_sent', 'We do not know if your message was sent.'],
    ['refused', 'This message cannot be sent. Change it and try again.'],
] as const)('says what happened and keeps the text: %s', (problem, text) => {
    const html = drawPanel({ problem, text: 'Hi' });

    expect(status(html)).toContain(text);
    expect(field(html)).toContain('value="Hi"');
    expect(html).toContain('>Send<');
    expect(html).toContain('Mine');
});

it.each([
    [
        'other_player',
        'You are now playing as someone else. Load the page again.',
    ],
    ['expired', 'This page has been open too long. Load it again to continue.'],
] as const)(
    'gives a way to load the page instead of sending: %s',
    (problem, text) => {
        const reload = vi.fn();
        vi.stubGlobal('window', { location: { reload } });
        const html = drawPanel({ problem, text: 'Hi' });

        expect(status(html)).toContain(text);
        expect(field(html)).toContain('value="Hi"');
        expect(field(html)).toContain('readOnly=""');
        expect(html).not.toContain('>Send<');

        pressed.Load();
        expect(reload).toHaveBeenCalledOnce();
        vi.unstubAllGlobals();
    },
);

it('says that the connection is lost, and keeps the messages', () => {
    const html = drawPanel({ isLost: true });

    expect(status(html)).toContain('Connection lost. Trying again…');
    expect(html).toContain('Mine');
});

it('says that the connection is lost before that a message may not be sent', () => {
    const changes = { problem: 'not_sent', text: 'Hi' } as const;

    expect(status(drawPanel({ ...changes, isLost: true }))).toContain(
        'Connection lost. Trying again…',
    );
    expect(status(drawPanel(changes))).toContain(
        'We do not know if your message was sent.',
    );
    // What the person must do something about still wins.
    expect(status(drawPanel({ problem: 'expired', isLost: true }))).toContain(
        'This page has been open too long.',
    );
});

it('has no messages and no field when the chat is closed for good', () => {
    const html = drawPanel({ problem: 'closed', messages: [], text: 'Hi' });

    expect(html).toContain('The chat is closed.');
    expect(html).not.toContain('<input');
    expect(html).not.toContain('role="log"');
    expect(html).not.toContain('No messages yet');
    expect(html).toContain('>Close</span>');
});

it('says that someone is writing, outside of what is read out', () => {
    const html = drawPanel({ isTyping: true });
    const log = html.indexOf('role="log"');

    expect(drawPanel()).not.toContain('Someone is writing');
    expect(html).toContain('Someone is writing');
    // The log has ended before it.
    expect(html.slice(log, html.indexOf('Someone is writing'))).toMatch(
        /<\/div><p[^>]*>$/,
    );
});

it('has one row in place of the messages of a hidden player', () => {
    const chat = chatWith({
        hiddenSeats: [1],
        messages: [
            { id: 1, seat: 1, text: 'One' },
            { id: 2, seat: 1, text: 'Two' },
            { id: 3, seat: 0, text: 'Mine' },
        ],
    });
    const html = draw(createElement(ChatPanel, { chat }));

    expect(html.match(/Messages from Bo are hidden/g)).toHaveLength(1);
    expect(html).not.toMatch(/One|Two/);
    expect(html).toContain('Mine');

    pressed.Show();
    expect(chat.show).toHaveBeenCalledWith(1);
});

it('closes on Escape, gives the focus back, and leaves the choice on the table alone', () => {
    const chat = chatWith();
    const press = (key: string, isComposing = false) => {
        const preventDefault = vi.fn();

        panel.onKeyDown({
            key,
            preventDefault,
            nativeEvent: { isComposing },
        } as unknown as KeyboardEvent);

        return preventDefault;
    };

    draw(createElement(ChatPanel, { chat }));

    press('a');
    // Escape also lets go of a word that is being put together.
    press('Escape', true);
    expect(chat.close).not.toHaveBeenCalled();

    expect(press('Escape')).toHaveBeenCalledOnce();
    expect(chat.close).toHaveBeenCalledOnce();
    expect(focusButton).toHaveBeenCalledOnce();
});
