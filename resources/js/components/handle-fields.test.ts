import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vite-plus/test';
import { AvatarPicker, HandleField } from './handle-fields';

vi.mock('@inertiajs/react', () => ({
    usePage: () => ({ props: { locale: 'en' } }),
}));

const picker = (defaultValue?: string | null, error?: string) =>
    renderToStaticMarkup(
        createElement(AvatarPicker, {
            avatars: [
                { value: 'general/meeple', label: 'Meeple' },
                { value: 'general/die', label: 'Die' },
            ],
            handle: 'anna',
            error,
            defaultValue,
        }),
    );

const checked = (defaultValue?: string | null) =>
    picker(defaultValue)
        .match(/<input[^>]*>/g)
        ?.filter((input) => input.includes(' checked='))
        .map((input) => /value="([^"]*)"/.exec(input)?.[1]);

it('selects the current avatar, and nothing without one or with one that is not offered', () => {
    expect(checked('general/die')).toEqual(['general/die']);
    expect(checked()).toEqual([]);
    expect(checked(null)).toEqual([]);
    expect(checked('gone-game/token')).toEqual([]);
});

it('shows each avatar beside its own name', () => {
    const choices = picker()
        .match(/<label.*?<\/label>/g)
        ?.map((label) => [
            /background-image:[^"]*\/([a-z-]+)\.svg/.exec(label)?.[1],
            /hyphens-auto">([^<]+)<\/span>/.exec(label)?.[1],
        ]);

    expect(choices).toEqual([
        ['meeple', 'Meeple'],
        ['die', 'Die'],
    ]);
});

it('is a group of radio buttons that the keyboard reaches', () => {
    const radios = picker().match(/<input[^>]*>/g)!;

    expect(picker()).toMatch(/^<fieldset[^>]*><legend[^>]*>Avatar<\/legend>/);
    expect(radios).toHaveLength(2);

    for (const radio of radios) {
        expect(radio).toContain('type="radio"');
        expect(radio).toContain('name="avatar"');
        expect(radio).not.toMatch(/tabindex|\shidden=|class="[^"]*\bhidden\b/);
        expect(radio).toContain('focus-visible:focus-table');
    }
});

it('marks the chosen avatar with a check mark, not by colour alone', () => {
    for (const label of picker('general/die').match(/<label.*?<\/label>/g)!) {
        // Drawn in every tile. The radio button before it decides whether it shows.
        expect(label).toMatch(
            /<input[^>]*class="[^"]*\bpeer\b.*<span aria-hidden="true" class="[^"]*\bhidden\b[^"]*\bpeer-checked:grid\b[^"]*"><svg/,
        );
    }
});

it('links the error to every avatar', () => {
    const html = picker(null, 'Choose an avatar');

    for (const radio of html.match(/<input[^>]*>/g)!) {
        expect(radio).toContain('aria-describedby="avatar-error"');
    }

    expect(html).toMatch(/<p[^>]*id="avatar-error"[^>]*>.*Choose an avatar/);
    expect(picker()).not.toContain('avatar-error');
});

it('links the error and the help to the handle', () => {
    const html = renderToStaticMarkup(
        createElement(HandleField, { error: 'Taken', help: 'Short' }),
    );

    expect(html).toContain('aria-describedby="handle-help handle-error"');
    expect(html).toContain('name="handle"');
});
