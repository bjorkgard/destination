import { createElement, isValidElement } from 'react';
import type { ReactElement, ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, expect, it, vi } from 'vite-plus/test';
import { setLocaleFrom } from '@/lib/i18n';
import type { GameData, GameEvent, GameMap, Rules } from '@/types/game';
import { LogSheet } from './log-sheet';

/** A static render has no portal, so the sheet is drawn in its place. */
vi.mock('@radix-ui/react-dialog', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@radix-ui/react-dialog')>()),
    Portal: ({ children }: { children: ReactNode }) => children,
}));

const map = {
    stations: [
        { id: 'a', name: 'Alfa' },
        { id: 'b', name: 'Beta' },
    ],
    routes: [{ id: 'a-b', from: 'a', to: 'b', length: 1, type: '1' }],
} as unknown as GameMap;

function render(events: object[]): string {
    return renderToStaticMarkup(
        createElement(LogSheet, {
            game: {
                isRoom: true,
                results: null,
                legalActions: [{ kind: 'draw_blind' }],
                events: events as GameEvent[],
                seats: [{ name: 'Sven' }, { name: 'Anna' }],
                view: { seat: 0, phase: 'choose_action', turnsLeft: null },
            } as unknown as GameData,
            map,
            rules: {} as Rules,
            deadline: null,
            isSending: false,
            isOpen: true,
            onClose: () => {},
            onSelectRoute: () => {},
            onCloseAutoFocus: () => {},
        }),
    );
}

beforeAll(() =>
    setLocaleFrom({ locale: 'en', translations: { locale: 'en', texts: {} } }),
);

it('lists what happened, and only a claimed route can be pressed', () => {
    const html = render([
        { sequence: 1, type: 'blind_card_drawn', data: { seat: 1 } },
        { sequence: 2, type: 'row_filled', data: { faceUp: [] } },
        {
            sequence: 3,
            type: 'route_claimed',
            data: { seat: 1, routeId: 'a-b', points: 1 },
        },
    ]);

    expect(html).toMatch(/<h2 [^>]*>Since your last move<\/h2>/);
    expect(html.match(/<li/g)).toHaveLength(2);
    expect(html).toMatch(/<p [^>]*>Anna drew from the deck\.<\/p>/);
    expect(html).toMatch(
        /<button [^>]*>Anna claimed Alfa – Beta for 1 point\.<\/button>/,
    );
});

it('says that nothing has happened', () => {
    expect(render([])).toContain('Nothing has happened yet.');
});

// There the status line has the title and the time only.
it('starts with the second line of the status on a phone on its side', () => {
    expect(render([])).toMatch(
        /<p class="hidden [^"]*table-side:block[^"]*">Draw cards\.<\/p>/,
    );
});

it('tells the page which route was pressed, and closes', () => {
    const onClose = vi.fn();
    const onSelectRoute = vi.fn();
    const sheet = LogSheet({
        game: {
            events: [
                {
                    sequence: 1,
                    type: 'route_claimed',
                    data: { seat: 1, routeId: 'a-b', points: 1 },
                },
            ],
            seats: [{ name: 'Sven' }, { name: 'Anna' }],
            view: { seat: 0 },
        } as unknown as GameData,
        map,
        rules: {} as Rules,
        deadline: null,
        isSending: false,
        isOpen: true,
        onClose,
        onSelectRoute,
        onCloseAutoFocus: () => {},
    });

    pressRow(sheet);

    expect(onSelectRoute).toHaveBeenCalledExactlyOnceWith('a-b');
    expect(onClose).toHaveBeenCalledOnce();
});

/** Presses the first button in the tree. */
function pressRow(tree: ReactNode): void {
    const find = (node: ReactNode): ReactElement | undefined => {
        if (Array.isArray(node)) {
            return node.map(find).find((found) => found !== undefined);
        }

        if (!isValidElement<{ children?: ReactNode }>(node)) {
            return undefined;
        }

        return node.type === 'button' ? node : find(node.props.children);
    };

    (find(tree) as ReactElement<{ onClick: () => void }>).props.onClick();
}
