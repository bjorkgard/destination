import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, expect, it } from 'vite-plus/test';
import { setLocaleFrom } from '@/lib/i18n';
import { saved } from '../lib/saved.test-helper';
import type { Match } from '../types';
import { StatusLine, statusText } from './status-line';

beforeAll(() =>
    setLocaleFrom({ locale: 'en', translations: { locale: 'en', texts: {} } }),
);

it.each<[string, Partial<Match>, string, string]>([
    ['start', {}, 'Your turn', '4 actions left'],
    ['start', { actionsLeft: 1 }, 'Your turn', '1 action left'],
    ['draw', {}, 'Your turn', 'Draw 2 cards'],
    ['second-epidemic', {}, 'Your turn', 'Epidemic'],
    ['over-the-limit', {}, 'Your turn', '8 cards, the limit is 7'],
    ['turn-of-bot', {}, "Ingrid's turn (bot)", '4 actions left'],
    ['asked-to-move', {}, "Ingrid's turn (bot)", 'Ingrid asks you'],
    ['forecast-of-three', {}, 'Your turn', 'Orders the infection cards'],
    [
        'draw',
        { phase: 'infection-card', infectionRate: 3 },
        'Your turn',
        'Spread to 3 cities',
    ],
    ['draw', { phase: 'spread', quietNights: 1 }, 'Your turn', 'No spread'],
    ['won', {}, 'The match is over', 'The team won'],
    ['lost-by-cards', {}, 'The match is over', 'The team lost'],
])('%s with %j says "%s" and "%s"', (name, changes, title, line) => {
    const { match, rules } = saved(name, changes);

    expect(statusText(match, rules)).toEqual({ title, line });
});

it('has the symbol of the role beside the pawn, and says no more than before', () => {
    const html = renderToStaticMarkup(
        createElement(StatusLine, {
            ...saved('turn-of-bot'),
            onOpenSince: () => {},
        }),
    );

    expect(html).toMatch(/aria-hidden="true" data-role="scientist"/);
    expect(html.replaceAll(/<[^>]*>/g, '')).toBe(
        'Ingrid&#x27;s turn (bot)4 actions left',
    );
});
