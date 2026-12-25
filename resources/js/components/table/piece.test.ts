import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vite-plus/test';
import { Piece } from './piece';
import type { PieceProps } from './piece';

function markup(props: PieceProps): string {
    return renderToStaticMarkup(createElement(Piece, props));
}

/** What is printed on the piece, without the ids that differ for each one. */
function printOf(seat: number): string {
    return markup({ seat })
        .replaceAll(`--color-player-${seat}`, '')
        .replaceAll(/id="[^"]*"|url\([^)]*\)/g, '');
}

it('is hidden from a screen reader unless it gets a name', () => {
    expect(markup({ seat: 0 })).toMatch(/^<svg[^>]* aria-hidden="true"/);
    expect(markup({ seat: 0 })).not.toContain('role=');

    const named = markup({ seat: 0, 'aria-label': 'Anna' });

    expect(named).toMatch(/^<svg[^>]* role="img"/);
    expect(named).toMatch(/^<svg[^>]* aria-label="Anna"/);
    expect(named).not.toMatch(/^<svg[^>]* aria-hidden/);
});

it('says that it is the last move', () => {
    expect(
        markup({ seat: 0, 'aria-label': 'Anna', isLastMove: true }),
    ).toContain('aria-label="Anna. Last move"');
    expect(
        markup({ seat: 0, isLastMove: true, 'aria-hidden': true }),
    ).not.toContain('aria-label');
});

it('has the colour of its seat, and another print for every seat', () => {
    const seats = [0, 1, 2, 3, 4];

    for (const seat of seats) {
        expect(markup({ seat })).toContain(`var(--color-player-${seat})`);
    }

    expect(new Set(seats.map(printOf)).size).toBe(5);
});

it('is lit from above, over the pattern and under the outline', () => {
    for (const seat of [0, 1, 2, 3, 4]) {
        const html = markup({ seat });
        const light = html.search(/<rect[^>]* fill="url\(#[^)]*-light\)"/);
        const [first, ...others] = html.match(/<stop[^>]*>/g)!;

        expect(html).toMatch(/<linearGradient[^>]* x2="0" y2="1"/);
        expect(first).toContain('stop-color="white"');
        expect(others.at(-1)).toContain('stop-color="var(--color-key)"');
        expect(light).toBeGreaterThan(html.lastIndexOf('fill-key'));
        expect(light).toBeLessThan(html.indexOf('stroke-key'));
    }
});

it('shows the shape of the seat as a marker', () => {
    const triangle = 'M12 6L18 17H6Z';

    expect(markup({ seat: 1, isMarker: true })).toContain(triangle);
    expect(markup({ seat: 1 })).not.toContain(triangle);
});

it('does not compile in combinations that cannot be', () => {
    const named: PieceProps = { seat: 0, 'aria-label': 'Anna' };
    // @ts-expect-error A piece belongs to a seat.
    const nobody: PieceProps = {};
    // @ts-expect-error Nothing lies in a piece.
    const filled: PieceProps = { seat: 0, children: 'Anna' };
    // @ts-expect-error A screen reader would not hear that it is the last move.
    const silent: PieceProps = { seat: 0, isLastMove: true };

    expect([named, nobody, filled, silent]).toHaveLength(4);
});
