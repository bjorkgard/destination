import { createElement } from 'react';
import type { ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vite-plus/test';
import CreateRoom from '../../pages/rooms/create';
import { ClosedRoom } from './closed-room';
import { FindRoomForm } from './find-room-form';

const { visit } = vi.hoisted(() => ({ visit: vi.fn() }));

vi.mock('@inertiajs/react', async () => {
    const { createElement: element } = await import('react');

    return {
        Head: () => null,
        Link: ({ children }: { children: string }) =>
            element('a', null, children),
        usePage: () => ({
            url: '/games/destination-goteborg/rooms/create',
            props: { locale: 'en', auth: { user: null } },
        }),
        router: { on: () => () => {}, visit },
    };
});

/** The field for the room code and the button after it. */
function findRoomForm(page: ReactElement): string {
    return /<form(?:(?!<form).)*id="room-code".*?<\/form>/s.exec(
        renderToStaticMarkup(page),
    )![0];
}

it.each([
    [
        'empty where a room is created',
        createElement(CreateRoom, { suggestedName: 'Anna' }),
        '',
    ],
    [
        'filled in where no room has the code',
        createElement(ClosedRoom, { code: 'K7M2PX', status: 'unknown' }),
        'K7M2PX',
    ],
])('is %s', (_, page, code) => {
    const form = findRoomForm(page);
    const input = /<input[^>]*>/.exec(form)![0];

    expect(input).toContain(`value="${code}"`);
    expect(input).toContain('name="code"');
    expect(input).toContain('aria-describedby="room-code-help"');
    expect(input).toContain('autoCapitalize="characters"');
    expect(input).not.toContain('aria-invalid=');
    expect(form).toContain('<label');
    expect(form).toMatch(/<button[^>]*type="submit"[^>]*>Find room<\/button>/);
});

it('sends the code that the form of a closed room is filled in with', () => {
    let form!: ReturnType<typeof FindRoomForm>;
    renderToStaticMarkup(
        createElement(() => (form = FindRoomForm({ code: 'K7M2PX' }))),
    );

    form.props.onSubmit({ preventDefault: () => {} } as any);

    expect(visit.mock.calls.map(([to]) => to.url)).toEqual([
        '/games/destination-goteborg/rooms/K7M2PX',
    ]);
});
