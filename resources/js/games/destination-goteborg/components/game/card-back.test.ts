import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, expect, it } from 'vite-plus/test';
import { setLocaleFrom } from '@/lib/i18n';
import { CardBack, drawUpright } from './card-back';

beforeAll(() =>
    setLocaleFrom({ locale: 'en', translations: { locale: 'en', texts: {} } }),
);

/** The drawing on the back, without the print over it. */
function drawing(kind: 'cards' | 'trips', isOnBoard: boolean): string {
    const html = renderToStaticMarkup(
        createElement(CardBack, { kind, count: 40, isOnBoard }),
    );

    return html.slice(0, html.indexOf('</svg>'));
}

/** Without a browser: a back whose attributes are changed in its HTML. */
function fakeBack(html: string) {
    const back = {
        html,
        querySelector: () => ({
            setAttribute: (name: string, value: string) => {
                back.html = back.html.replace(
                    new RegExp(`(<svg [^>]*?${name}=")[^"]*`),
                    `$1${value}`,
                );
            },
            firstElementChild: {
                removeAttribute: (name: string) => {
                    back.html = back.html.replace(
                        new RegExp(`(<g) ${name}="[^"]*"`),
                        '$1',
                    );
                },
            },
        }),
    };

    return back;
}

it.each(['cards', 'trips'] as const)(
    'draws a back of the %s that lay on its side as on a card that stands',
    (kind) => {
        const back = fakeBack(drawing(kind, true));

        expect(back.html).not.toBe(drawing(kind, false));
        drawUpright(back as unknown as Element);
        expect(back.html).toBe(drawing(kind, false));

        // One that stood already stays as it is.
        drawUpright(back as unknown as Element);
        expect(back.html).toBe(drawing(kind, false));
    },
);
