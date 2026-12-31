import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, describe, expect, it } from 'vite-plus/test';
import { setLocaleFrom } from '@/lib/i18n';
import type { ProfileMap } from '@/types/profile';
import { LineMap } from './line-map';

beforeAll(() =>
    setLocaleFrom({ locale: 'en', translations: { locale: 'en', texts: {} } }),
);

const map: ProfileMap = JSON.parse(
    readFileSync(
        new URL('../../../maps/goteborg.json', import.meta.url),
        'utf8',
    ),
);

describe('the map of a profile', () => {
    // It lies on navy, and shares the names with the pale board of a match.
    it('has white names with a navy edge, and no colour of the board', () => {
        const markup = renderToStaticMarkup(
            createElement(LineMap, {
                map,
                claims: { 'korsvagen-molndal-a': 3 },
                label: 'Map',
            }),
        );
        const names = [...markup.matchAll(/<text[^>]*class="([^"]*)"/g)].map(
            ([, classes]) => classes,
        );

        expect(names).toEqual([
            'fill-white stroke-game-navy',
            'fill-white stroke-game-navy',
        ]);
        expect(markup).not.toMatch(/on-board|--color-(strip|name-edge|copper)/);
    });
});
