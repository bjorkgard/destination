import { createElement } from 'react';
import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, expect, it, vi } from 'vite-plus/test';
import { setLocaleFrom } from '@/lib/i18n';
import { COACH_TEXT_ID, CoachCard } from './coach';

vi.mock('@inertiajs/react', async (importOriginal) => ({
    ...(await importOriginal<object>()),
    Link: ({ children }: { children: ReactNode }) =>
        createElement('a', null, children),
    usePage: () => ({ url: '/' }),
}));

beforeAll(() =>
    setLocaleFrom({ locale: 'en', translations: { locale: 'en', texts: {} } }),
);

/** The labels of what can be pressed after the text, in the order of Tab. */
function actions(
    step: number,
    { isBotsPlaying = false, isWaitingForMove = false, hasHint = false } = {},
): string[] {
    const html = renderToStaticMarkup(
        createElement(CoachCard, {
            coach: { step, shown: 0, hasHint },
            isBotsPlaying,
            isWaitingForMove,
            onReadOn: () => {},
            onRestart: () => {},
        }),
    );

    return html
        .slice(html.indexOf(`id="${COACH_TEXT_ID}"`))
        .match(/<(button|a)\b.*?<\/\1>/g)!
        .map((control) => control.replaceAll(/<[^>]*>/g, ''));
}

it.each([
    ['the start', 1, {}, ['Start', 'Leave guide']],
    ['a step to read', 7, {}, ['Next', 'Leave guide']],
    ['a step with a move', 3, { isWaitingForMove: true }, ['Leave guide']],
    ["the bots' turns", 7, { isBotsPlaying: true }, ['Leave guide']],
    ['the end', 9, {}, ['Start a real game', 'Play again', 'Leave guide']],
])(
    'has after its text the way on in %s, then the way out',
    (_, step, state, labels) => {
        expect(actions(step, state)).toEqual(labels);
    },
);
