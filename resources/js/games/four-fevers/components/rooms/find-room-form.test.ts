import { afterEach, beforeEach, expect, it, vi } from 'vite-plus/test';
import { VisitErrorBanner } from '@/components/game/banner';
import { TextField } from '@/components/rooms/text-field';
import { draw, leave } from '../../fakes.test-helper';
import { findAll } from '../../rooms.test-helper';
import { FindRoomForm } from './find-room-form';

const { visits, focus } = vi.hoisted(() => ({
    visits: [] as { url: string; options: Record<string, any> }[],
    focus: vi.fn(),
}));

vi.mock('react', async (importOriginal) => ({
    ...(await importOriginal<typeof import('react')>()),
    ...(await import('../../fakes.test-helper')).hooks,
}));

vi.mock('@inertiajs/react', () => ({
    Link: () => null,
    router: {
        visit: ({ url }: { url: string }, options: Record<string, unknown>) =>
            visits.push({ url, options }),
    },
}));

let form: ReturnType<typeof FindRoomForm>;

const render = () => (form = draw(() => FindRoomForm({})));
const field = () => findAll(form, ({ type }) => type === TextField)[0].props;

function submit(code: string) {
    render();
    field().onChange({ target: { value: code } });
    render();
    form.props.onSubmit({ preventDefault: () => {} } as any);
    render();
}

beforeEach(() => {
    vi.stubGlobal('document', {
        getElementById: (id: string) => (id === 'room-code' ? { focus } : null),
    });
});

afterEach(() => {
    leave();
    visits.length = 0;
    focus.mockReset();
    vi.unstubAllGlobals();
});

it('says at the field why a code cannot be right, each time', () => {
    submit('K7M2P0');
    expect(field().error).toBe(
        'Room codes never contain 0, O, 1, I or L. Check the code.',
    );
    submit('K7M2P0');

    expect(focus).toHaveBeenCalledTimes(2);
    expect(visits).toEqual([]);
});

it('visits the room of this game, and can try again when that fails', () => {
    submit(' k7m-2 px ');
    expect(visits.map(({ url }) => url)).toEqual([
        '/games/four-fevers/rooms/K7M2PX',
    ]);

    visits[0].options.onNetworkError();
    visits[0].options.onFinish({ cancelled: false });
    render();
    expect(
        findAll(form, ({ type }) => type === VisitErrorBanner)[0].props.error,
    ).toEqual({ kind: 'offline' });

    submit('K7M2PX');
    expect(visits).toHaveLength(2);
});
