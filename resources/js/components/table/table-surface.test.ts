import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vite-plus/test';
import type { LampAim } from '@/lib/lamp';
import { TableSurface } from './table-surface';

const onHand: LampAim = { target: 'hand', pool: 'area', isDown: false };

function countGrounds(markup: string): number {
    return markup.split('aria-hidden="true" data-lamp-ground').length - 1;
}

it('gives its attributes to the root', () => {
    expect(
        renderToStaticMarkup(
            createElement(TableSurface, {
                role: 'region',
                'aria-label': 'Table',
                className: 'rounded-none',
                material: 'felt',
            }),
        ),
    ).toMatch(
        /^<div class="(?!.*rounded-felt)[^"]*rounded-none[^"]*" role="region" aria-label="Table"><\/div>$/,
    );
});

it('draws the lamp of the outermost surface on every surface, hidden from screen readers', () => {
    const markup = renderToStaticMarkup(
        createElement(
            TableSurface,
            { lamp: onHand },
            createElement(TableSurface, { material: 'felt' }),
        ),
    );

    expect(countGrounds(markup)).toBe(2);
});

it('takes no lamp on a surface inside another', () => {
    const markup = renderToStaticMarkup(
        createElement(
            TableSurface,
            null,
            createElement(TableSurface, { lamp: onHand }),
        ),
    );

    expect(countGrounds(markup)).toBe(0);
});
