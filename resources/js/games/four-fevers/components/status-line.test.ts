import { beforeAll, expect, it } from 'vite-plus/test';
import { setLocaleFrom } from '@/lib/i18n';
import { saved } from '../lib/saved.test-helper';
import type { Match } from '../types';
import { statusText } from './status-line';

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
