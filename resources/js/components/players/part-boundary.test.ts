import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, expect, it, vi } from 'vite-plus/test';
import { PartBoundary } from './part-boundary';

afterEach(() => {
    vi.restoreAllMocks();
});

const fallback = createElement('p', null, 'Fallback');

it('draws the fallback for a child that throws, and leaves what stands beside it', () => {
    // React writes the error there.
    vi.spyOn(console, 'error').mockImplementation(() => {});

    const Broken = () => {
        throw new Error('broken part');
    };

    expect(
        renderToStaticMarkup(
            createElement(
                'div',
                null,
                createElement('p', null, 'Before'),
                createElement(PartBoundary, {
                    fallback,
                    children: createElement(Broken),
                }),
                createElement('p', null, 'After'),
            ),
        ),
    ).toBe('<div><p>Before</p><p>Fallback</p><p>After</p></div>');
});

// The server renderer never asks a boundary for its state, so the browser's half is asked for by hand.
it('draws the fallback in the state after an error', () => {
    const boundary = new PartBoundary({
        fallback,
        children: createElement('p', null, 'Part'),
    });

    expect(renderToStaticMarkup(boundary.render())).toBe('<p>Part</p>');

    boundary.state = PartBoundary.getDerivedStateFromError();

    expect(renderToStaticMarkup(boundary.render())).toBe('<p>Fallback</p>');
});
