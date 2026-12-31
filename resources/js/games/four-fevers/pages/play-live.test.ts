import { afterEach, expect, it, vi } from 'vite-plus/test';
import { Choices } from '../components/choices';
import { draw, leave } from '../fakes.test-helper';
import { difficulties, findAll } from '../rooms.test-helper';
import Play from './play';

const { visits } = vi.hoisted(() => ({
    visits: [] as { route: any; options: Record<string, any> }[],
}));

vi.mock('react', async (importOriginal) => ({
    ...(await importOriginal<typeof import('react')>()),
    ...(await import('../fakes.test-helper')).hooks,
}));

vi.mock('@inertiajs/react', () => ({
    Head: () => null,
    Link: () => null,
    router: {
        visit: (route: unknown, options: Record<string, unknown>) =>
            visits.push({ route, options }),
    },
    usePage: () => ({ props: { locale: 'en' } }),
}));

afterEach(() => {
    leave();
    visits.length = 0;
});

const show = () => draw(() => Play({ difficulties }));

const choice = (heading: string) =>
    findAll(
        show(),
        ({ type, props }) => type === Choices && props.heading === heading,
    )[0].props;

function start() {
    findAll(
        show(),
        ({ props }) => props.children === 'Start game',
    )[0].props.onClick();
}

it('starts with normal teammates when nothing is chosen', () => {
    expect(choice('Bot level').value).toBe('normal');

    start();

    expect(visits[0].route.url).toBe('/games/four-fevers/play');
    expect(visits[0].options.data).toEqual({
        bots: ['normal', 'normal'],
        difficulty: 'introductory',
    });
});

it('sends the level that is chosen for every teammate', () => {
    choice('Bot level').onChange('easy');
    choice('Number of teammates').onChange('3');

    expect(choice('Bot level').value).toBe('easy');

    start();

    expect(visits[0].options.data.bots).toEqual(['easy', 'easy', 'easy']);
    expect(choice('Bot level').isDisabled).toBe(true);
});

it('sends hard teammates when that level is chosen', () => {
    choice('Bot level').onChange('hard');

    start();

    expect(visits[0].options.data.bots).toEqual(['hard', 'hard']);
});
