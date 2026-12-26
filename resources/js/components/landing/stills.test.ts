import { readFileSync } from 'node:fs';
import { expect, it } from 'vite-plus/test';

type Stills = {
    sources: {
        media: string | null;
        still: string;
        widths: number[];
        sizes: string;
    }[];
};

type Crops = Record<string, Record<string, number[]>>;

const stillsFiles = import.meta.glob<Stills>(
    '../../../games/*/landing/stills.json',
    { eager: true, import: 'default' },
);
const cropsFiles = import.meta.glob<Crops>(
    '../../../games/*/landing/crops.json',
    { eager: true, import: 'default' },
);

/** The window shapes and the places in the stills of every game that has a scene. */
const scenes = Object.entries(stillsFiles).map(([path, { sources }]) => ({
    slug: path.split('/').at(-3),
    sources,
    crops: cropsFiles[path.replace('stills.json', 'crops.json')],
}));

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

/** The custom properties that the server makes of the places (LandingScenes). */
function placesOf(crops: Crops) {
    return Object.fromEntries(
        Object.entries(crops).flatMap(([still, zones]) =>
            Object.entries(zones).flatMap(([zone, edges]) =>
                ['left', 'top', 'right', 'bottom'].map((edge, index) => [
                    `--${still}-${zone}-${edge}`,
                    edges[index],
                ]),
            ),
        ),
    );
}

/** The width that landing.css draws the still at, with every var() filled in. */
function drawnWidth(crops: Crops, media: string | null, bar: string): string {
    const values: Record<string, unknown> = {
        ...placesOf(crops),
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

it('finds the scene of every game', () => {
    expect(scenes).not.toEqual([]);
});

it.each(scenes)(
    'tells the browser the widths that the CSS draws the stills at: $slug',
    ({ sources, crops }) => {
        const [phone, tall, wide, band] = sources;
        const [narrowBar, wideBar] = [
            heroOf(null)['--bar'],
            heroOf('(min-width: 40rem)')['--bar'],
        ];

        expect([narrowBar, wideBar]).toEqual(['3.5rem', '4rem']);
        expect(phone.sizes).toBe(drawnWidth(crops, tall.media, narrowBar));
        expect(tall.sizes).toBe(drawnWidth(crops, tall.media, wideBar));
        expect(wide.sizes).toBe(drawnWidth(crops, wide.media, wideBar));
        expect(band.sizes).toBe(
            `(min-width: 40rem) ${drawnWidth(crops, null, wideBar)}, ${drawnWidth(crops, null, narrowBar)}`,
        );
    },
);

it.each(scenes)(
    'gives a phone only the small tall still, and then follows the CSS: $slug',
    ({ sources }) => {
        const [phone, tall, wide, band] = sources;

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
    },
);
