import { createElement } from 'react';
import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vite-plus/test';
import AppLayout from '@/layouts/app-layout';
import visitors from '../../../../tests/Fixtures/landing/first-screen.json';
import otherScene from '../../../../tests/Fixtures/landing/public-counter/scene.json';
import scene from '../../../../tests/Fixtures/landing/scene.json';
import classes from './classes.json';
import { LandingHero } from './hero';

vi.mock('@inertiajs/react', async () => {
    const { createElement: element } = await import('react');

    return {
        Link: ({
            href,
            ...props
        }: {
            href: string | { url: string };
            children?: ReactNode;
        }) =>
            element('a', {
                href: typeof href === 'string' ? href : href.url,
                ...props,
            }),
        router: { on: () => () => {} },
        usePage: () => ({
            url: '/',
            props: { name: 'Game Room', auth: { user: null }, version: '1' },
        }),
    };
});

const visitor = {
    name: null,
    isReturningGuest: false,
    playAddress: '/lobby',
    scene,
};

function markup(props: Partial<Parameters<typeof LandingHero>[0]> = {}) {
    return renderToStaticMarkup(
        createElement(LandingHero, { ...visitor, ...props }),
    );
}

const attributes = (html: string, name: string) =>
    [...html.matchAll(new RegExp(` ${name}="([^"]*)"`, 'gi'))].map(
        ([, value]) => value,
    );

// tests/Feature/LandingTest.php compares the HTML of the server with the same file.
it.each(Object.entries(visitors))(
    'gives a visitor who is %s the ways in that the server writes',
    (_kind, { handle, isReturningGuest, playAddress, actions }) => {
        const html = markup({ name: handle, isReturningGuest, playAddress });
        const links = [
            ...html.matchAll(/<a [^>]*?href="([^"]*)"[^>]*>(.*?)<\/a>/g),
        ].map(([, address, label]) => ({
            text: label.replaceAll(/<[^>]*>/g, ''),
            address,
        }));

        expect(links).toEqual(actions);
        expect(html.includes('There are no games to play right now.')).toBe(
            playAddress === null,
        );
    },
);

it('draws the first screen with the classes that the server uses', () => {
    const drawn = [
        visitor,
        { ...visitor, name: 'Anna' },
        { ...visitor, playAddress: null },
    ].flatMap((one) =>
        attributes(
            renderToStaticMarkup(
                createElement(AppLayout, null, createElement(LandingHero, one)),
            ),
            'class',
        ),
    );
    const { needsScripts: _onlyWithoutScripts, ...shared } = classes;

    expect(drawn).toEqual(expect.arrayContaining(Object.values(shared)));
});

// tests/Feature/LandingTest.php checks that the server gives and writes the same scenes.
it.each([scene, otherScene])(
    'draws the picture and the places of the scene it is given: $slug',
    (one) => {
        const html = markup({ scene: one });
        const [hero] = /<[^>]*landing-hero[^>]*>/.exec(html)!;

        expect(attributes(html, 'srcset')).toEqual(
            one.sources.map(({ srcset }) => srcset),
        );
        expect(attributes(html, 'type')).toEqual(
            one.sources.map(({ type }) => type),
        );
        expect(attributes(html, 'sizes')).toEqual(
            one.sources.map(({ sizes }) => sizes),
        );
        expect(attributes(html, 'media')).toEqual(
            one.sources.flatMap(({ media }) => media ?? []),
        );
        expect(attributes(hero, 'style')).toEqual([
            Object.entries(one.places)
                .map(([name, share]) => `${name}:${share}`)
                .join(';'),
        ]);
        // With an address of its own on the <img>, Safari downloads a second still.
        expect(attributes(html, 'src')).toEqual([]);
    },
);

it('asks for no picture that exists when it previews a failed one', () => {
    const files = attributes(markup({ picture: 'failed' }), 'srcset');

    expect(files).toHaveLength(scene.sources.length);
    expect(files.join()).not.toContain('/table-');
});

// A piece of the layer in the first drawing would be downloaded before the still, also for those who want none.
it('draws only the still until the moving layer has loaded', () => {
    const html = markup();

    expect(html.match(/<img/g)).toHaveLength(1);
    expect(html).not.toContain('/layer/');
});

// A selection may start beside the words, so the column must meet the pointer. The areas of the layer that answer are z-1.
it('leaves the column to the pointer, and lays the words over what answers in the picture', () => {
    expect(classes.column).not.toContain('pointer-events-none');
    expect(classes.words.split(' ')).toEqual(
        expect.arrayContaining(['relative', 'z-2']),
    );
});

it('keeps the ways in when there is no picture', () => {
    expect(markup({ picture: 'not-loaded' })).not.toContain('<img');
    expect(attributes(markup({ picture: 'not-loaded' }), 'href')).toEqual(
        attributes(markup(), 'href'),
    );
});
