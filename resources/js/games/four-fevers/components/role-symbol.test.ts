import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vite-plus/test';
import { ROLES } from '../lib/roles';
import { RoleSymbol } from './role-symbol';

const markup = (role: (typeof ROLES)[number]) =>
    renderToStaticMarkup(createElement(RoleSymbol, { role }));

it('every role has a symbol of its own', () => {
    const drawings = ROLES.map((role) =>
        markup(role).replace(/^<svg[^>]*>/, ''),
    );

    expect(new Set(drawings).size).toBe(7);
});

it.each(ROLES)(
    'the symbol of %s is hidden from screen readers, and has the colour of the text and no other',
    (role) => {
        const html = markup(role);
        const colours = [...html.matchAll(/ (?:fill|stroke)="([^"]+)"/g)].map(
            ([, colour]) => colour,
        );

        expect(html).toContain('aria-hidden="true"');
        expect(colours).toContain('currentColor');
        expect(
            colours.filter((one) => one !== 'currentColor' && one !== 'none'),
        ).toEqual([]);
    },
);
