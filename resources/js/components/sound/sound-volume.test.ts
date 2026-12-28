import { createElement } from 'react';
import type { ComponentProps, ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, expect, it, vi } from 'vite-plus/test';
import {
    DropdownMenu,
    DropdownMenuContent,
} from '@/components/ui/dropdown-menu';
import type { DropdownMenuItem } from '@/components/ui/dropdown-menu';
import { setLocaleFrom } from '@/lib/i18n';
import { chooseSound, soundChoice } from '@/lib/sound';
import { SoundVolume } from './sound-volume';

type Item = ComponentProps<typeof DropdownMenuItem>;

const { menu } = vi.hoisted(() => ({ menu: { items: [] as Item[] } }));

// A static render has no portal, so the open menu is drawn in place. What its rows are given is kept.
vi.mock('@radix-ui/react-dropdown-menu', async (importOriginal) => {
    const actual =
        await importOriginal<typeof import('@radix-ui/react-dropdown-menu')>();

    return {
        ...actual,
        Portal: ({ children }: { children: ReactNode }) => children,
        Item: (props: Item) => {
            menu.items.push(props);

            return createElement(actual.Item, props);
        },
    };
});

// A static render always sees the default choice, so the hook hands over the choice as it is now.
vi.mock('@/hooks/use-sounds', async () => {
    const { soundChoice } = await import('@/lib/sound');

    return { useSoundChoice: soundChoice };
});

beforeEach(() => {
    menu.items = [];
    setLocaleFrom({ locale: 'en', translations: { locale: 'en', texts: {} } });
    chooseSound({ isOn: false, volume: 'low' });
});

const draw = () =>
    renderToStaticMarkup(
        createElement(
            DropdownMenu,
            { open: true },
            createElement(
                DropdownMenuContent,
                null,
                createElement(SoundVolume),
            ),
        ),
    );

/** The text and the state of each level, as a screen reader gets them. */
const levels = () =>
    [...draw().matchAll(/<div([^>]*role="menuitemradio"[^>]*)>([^<>]+)/g)].map(
        ([, attributes, name]) => [
            name,
            /aria-checked="(\w+)"/.exec(attributes)![1],
        ],
    );

/** A press on a row, as the menu hands it on. */
const select = (item: Item) => {
    const event = new Event('menu.itemSelect', { cancelable: true });

    item.onSelect!(event);

    return event;
};

it('is a group named Volume, with the level in use checked', () => {
    const html = draw();
    const label = /role="group"[^>]*aria-labelledby="([^"]+)"/.exec(html)![1];

    expect(html).toMatch(new RegExp(`id="${label}"[^>]*>Volume<`));
    expect(levels()).toEqual([
        ['Low', 'true'],
        ['Medium', 'false'],
        ['High', 'false'],
    ]);
});

it('moves the check mark to the level that was chosen', () => {
    chooseSound({ volume: 'high' });

    expect(levels()).toEqual([
        ['Low', 'false'],
        ['Medium', 'false'],
        ['High', 'true'],
    ]);
    expect(draw().match(/>([^<>]+)<svg/g)).toEqual(['>High<svg']);
});

it('saves a level picked while sound is off, and leaves sound off', () => {
    draw();
    select(menu.items[2]);

    expect(soundChoice()).toEqual({ isOn: false, volume: 'high' });
});

it('leaves the menu open, so that levels can be compared', () => {
    draw();

    menu.items.forEach((item) => {
        expect(select(item).defaultPrevented).toBe(true);
    });
    expect(menu.items).toHaveLength(3);
});
