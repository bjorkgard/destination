import { readFileSync } from 'node:fs';
import { expect, it } from 'vite-plus/test';
import stills from '../../../art/landing/stills.json';
import places from '../../../../tests/Fixtures/landing/places.json';
import { PLACES } from './stills';

const css = readFileSync(new URL('./landing.css', import.meta.url), 'utf8')
    .replaceAll(/\/\*.*?\*\//gs, '')
    .replaceAll(/\s+/g, ' ')
    .replaceAll('( ', '(')
    .replaceAll(' )', ')');

/** The custom properties that the hero has, in the media condition or outside all of them. */
function heroOf(media: string | null): Record<string, string> {
    const [base, ...conditional] = css.split('@media ');
    const part =
        media === null
            ? base
            : conditional.find((text) => text.startsWith(`${media} {`));

    if (part === undefined) {
        throw new Error(`landing.css has no @media ${media}`);
    }

    const [, body] = /\.landing-hero \{([^}]*)\}/.exec(part)!;

    return Object.fromEntries(
        [...body.matchAll(/(--[\w-]+): ([^;]+);/g)].map(([, name, value]) => [
            name,
            value,
        ]),
    );
}

/** The width that landing.css draws the still at, with every var() filled in. */
function drawnWidth(media: string | null, bar: string): string {
    const values: Record<string, unknown> = {
        ...PLACES,
        ...heroOf(null),
        ...(media === null ? {} : heroOf(media)),
        '--bar': bar,
    };
    let width = 'var(--still)';

    while (width.includes('var(')) {
        width = width.replaceAll(/var\((--[\w-]+)\)/g, (_, name: string) =>
            String(values[name]),
        );
    }

    return width;
}

// tests/Feature/LandingTest.php compares the style that the server writes with the same file.
it('gives the CSS the places that the server gives it', () => {
    expect(
        Object.fromEntries(
            Object.entries(PLACES).map(([name, share]) => [
                name,
                String(share),
            ]),
        ),
    ).toEqual(places);
});

it('tells the browser the widths that the CSS draws the stills at', () => {
    const [phone, tall, wide, band] = stills.sources;
    const [narrowBar, wideBar] = [
        heroOf(null)['--bar'],
        heroOf('(min-width: 40rem)')['--bar'],
    ];

    expect([narrowBar, wideBar]).toEqual(['3.5rem', '4rem']);
    expect(phone.sizes).toBe(drawnWidth(tall.media, narrowBar));
    expect(tall.sizes).toBe(drawnWidth(tall.media, wideBar));
    expect(wide.sizes).toBe(drawnWidth(wide.media, wideBar));
    expect(band.sizes).toBe(
        `(min-width: 40rem) ${drawnWidth(null, wideBar)}, ${drawnWidth(null, narrowBar)}`,
    );
});

it('gives a phone only the small tall still, and then follows the CSS', () => {
    const [phone, tall, wide, band] = stills.sources;

    expect(phone.media).toBe(`${tall.media} and (max-width: 39.99em)`);
    expect(phone.widths).toEqual([720]);
    expect([phone, tall, wide, band].map(({ still }) => still)).toEqual([
        'tall',
        'tall',
        'wide',
        'wide',
    ]);
    // In the CSS the last match wins, and in the picture the first.
    expect(css.indexOf(`@media ${tall.media} {`)).toBeGreaterThan(
        css.indexOf(`@media ${wide.media} {`),
    );
    expect(band.media).toBeNull();
});
