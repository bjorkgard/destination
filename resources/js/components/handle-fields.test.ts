import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vite-plus/test';
import { AvatarPicker } from './handle-fields';

vi.mock('@inertiajs/react', () => ({
    usePage: () => ({ props: { locale: 'en' } }),
}));

const checked = (defaultValue?: string | null) =>
    renderToStaticMarkup(
        createElement(AvatarPicker, {
            avatars: [
                { value: 'general/meeple', label: 'Meeple' },
                { value: 'general/die', label: 'Die' },
            ],
            handle: 'anna',
            error: undefined,
            defaultValue,
        }),
    )
        .match(/<input[^>]*>/g)
        ?.filter((input) => input.includes('checked'))
        .map((input) => /value="([^"]*)"/.exec(input)?.[1]);

it('selects the current avatar, and nothing without one or with one that is not offered', () => {
    expect(checked('general/die')).toEqual(['general/die']);
    expect(checked()).toEqual([]);
    expect(checked(null)).toEqual([]);
    expect(checked('gone-game/token')).toEqual([]);
});
