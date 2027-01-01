import { readFileSync } from 'node:fs';
import type { FunctionComponent, ReactElement } from 'react';
import {
    afterEach,
    beforeAll,
    beforeEach,
    describe,
    expect,
    it,
    vi,
} from 'vite-plus/test';
import { setLocaleFrom } from '@/lib/i18n';
import { draw, leave, server } from '../fakes.test-helper';
import type { GuideScript } from '../lib/guide';
import { all, drawParts, isShown, select, textOf } from '../tree.test-helper';
import type { Drawn } from '../tree.test-helper';
import type { Table } from '../types';
import Guide from './guide';

/** What lives outside the page that the fakes draw: the hooks of the guide round it, and what the browser keeps. */
const outside = vi.hoisted(() => ({
    isRunning: false,
    isStale: false,
    slots: [] as { value: unknown }[],
    next: 0,
    kept: new Map<string, unknown>(),
    url: '/games/four-fevers/how-to-play/match',
}));

vi.mock('react', async (importOriginal) => {
    const { hooks } = await import('../fakes.test-helper');
    const { hooksFor } = await import('../tree.test-helper');
    const useState = (initial: unknown) => {
        if (!outside.isRunning) {
            return hooks.useState(initial);
        }

        const slot = (outside.slots[outside.next++] ??= {
            value: typeof initial === 'function' ? initial() : initial,
        });

        return [
            slot.value,
            (next: unknown) => {
                slot.value =
                    typeof next === 'function' ? next(slot.value) : next;
                outside.isStale = true;
            },
        ];
    };

    return {
        ...(await importOriginal<typeof import('react')>()),
        ...hooksFor({ ...hooks, useState }),
    };
});
vi.mock('@inertiajs/react', async () => {
    const { hooks, inertia } = await import('../fakes.test-helper');

    return {
        ...inertia,
        Link: 'a',
        router: {},
        usePage: () => ({ url: outside.url, props: { locale: 'en' } }),
        // By key, as the browser does it for the back button.
        useRemember: (initial: unknown, key: string) => {
            const [value, setValue] = hooks.useState(
                outside.kept.get(key) ?? initial,
            ) as [unknown, (next: unknown) => void];

            return [
                value,
                (next: unknown) => {
                    outside.kept.set(key, next);
                    setValue(next);
                },
            ];
        },
    };
});
vi.mock('@/hooks/use-arrival', () => ({ useArrival: () => {} }));
vi.mock('../components/use-arrow-keys', () => ({ useArrowKeys: () => ({}) }));
vi.mock('../components/use-map-view', () => ({
    useCoveredHeight: () => 0,
    useMapView: () => ({ isWhole: true, toggle: () => {} }),
}));
// It measures what lies on it.
vi.mock('@/components/table/table-surface', () => ({
    TableSurface: ({ children }: { children: unknown }) => children,
}));
vi.mock('@/components/sound/sound-button', () => ({
    SoundButton: () => null,
}));
// A press on the map goes by where it lands, so each ring has a place to press here. world-map.test.ts draws the real ones.
vi.mock('../components/world-map', async () => {
    const { createElement } =
        await vi.importActual<typeof import('react')>('react');

    return {
        WorldMap: ({
            marks,
            onPress,
        }: {
            marks: Map<string, string>;
            onPress: (cityIds: string[]) => void;
        }) =>
            [...marks].map(([id, mark]) =>
                createElement('i', {
                    key: id,
                    'data-ring-of': id,
                    'data-guide-pointer': mark === 'guide' ? '' : undefined,
                    onClick: () => onPress([id]),
                }),
            ),
    };
});
vi.mock('@/components/ui/dropdown-menu', async () => {
    const { createElement } =
        await vi.importActual<typeof import('react')>('react');
    const open = ({ children }: { children?: unknown }) => children;

    return {
        DropdownMenu: open,
        DropdownMenuTrigger: open,
        DropdownMenuContent: open,
        DropdownMenuItem: ({
            children,
            onSelect,
        }: {
            children: string;
            onSelect?: () => void;
        }) => createElement('li', { onClick: onSelect }, children),
    };
});
vi.mock('@/components/table/sheet-dialog', async () => {
    const { createElement } =
        await vi.importActual<typeof import('react')>('react');
    let close = () => {};

    return {
        SheetDialog: ({
            children,
            onOpenChange,
        }: {
            children: unknown;
            onOpenChange: (isOpen: boolean) => void;
        }) => {
            close = () => onOpenChange(false);

            return children;
        },
        SheetDialogContent: ({ children }: { children: string }) =>
            createElement(
                'div',
                { role: 'dialog' },
                children,
                createElement('button', { 'data-close': '', onClick: close }),
            ),
    };
});

const props = JSON.parse(
    readFileSync('tests/Fixtures/Games/FourFevers/guide.json', 'utf8'),
) as { guide: GuideScript } & Pick<Table, 'map' | 'rules'>;

let page: unknown;
let parts: Drawn;
let table: Table;
let key: string | null;
let focused: string[];
let nextFrame: (() => void) | null;

function render() {
    do {
        outside.isStale = false;
        outside.next = 0;
        outside.isRunning = true;

        const element = Guide(props) as ReactElement<
            Table,
            FunctionComponent<Table>
        >;

        outside.isRunning = false;

        // React begins a page with another key anew.
        if (key !== null && key !== element.key) {
            leave();
        }

        ({ key } = element);
        draw(() => {
            page = element.type(element.props);
        });
    } while (outside.isStale);

    parts = drawParts(page);
    table = findTable(page);
    // What the page marks is there in the next picture.
    nextFrame?.();
}

/** The position that the map gets, and with it all others. */
function findTable(at: unknown): Table {
    const found = JSON.stringify(at, (name, value: unknown) =>
        name === '_owner' || name === '_store' ? undefined : value,
    );
    const [, version] = /"version":(\d+)/.exec(found)!;

    return {
        ...props,
        match:
            props.guide.steps.find(
                ({ position }) => position.version === Number(version),
            )?.position ?? props.guide.start,
    };
}

const find = (selector: string) => select(parts, selector);
const button = (text: string) =>
    all(parts).find(
        (node) => node.props.onClick !== undefined && textOf(node) === text,
    )!;
const step = () => Number(/Step (\d+) of 12/.exec(textOf(parts))![1]);
const hint = () => find('[data-hint]').map(textOf).join();
const marked = (hasList = true) =>
    find('[data-guide-pointer]').filter((node) => isShown(node, hasList));

/** A press a while after the one before, and the page that it leads to. */
async function press(node: Drawn | undefined) {
    await vi.advanceTimersByTimeAsync(1_000);
    (node!.props.onClick as (event: unknown) => void)({
        target: node,
        currentTarget: node,
        preventDefault: () => {},
    });
    await vi.advanceTimersByTimeAsync(0);
    render();
}

type Way = { through: 'map' | 'Cities'; hasList: boolean };

/** Presses what is marked. Where the map and "Cities" both are, it takes the one that the person uses. */
async function pressMarked({ through, hasList }: Way) {
    const nodes = marked(hasList);

    expect(nodes, `what is marked in step ${step()}`).not.toEqual([]);

    await press(
        nodes.find(
            ({ props: has }) =>
                ('data-ring-of' in has && through === 'map') ||
                ('data-cities' in has && through === 'Cities'),
        ) ?? nodes[0],
    );
}

const USUAL: Way = { through: 'map', hasList: true };

async function playTo(goal: number, way = USUAL) {
    for (let presses = 0; step() !== goal; presses++) {
        expect(presses).toBeLessThan(40);
        await pressMarked(way);
    }
}

beforeAll(() =>
    setLocaleFrom({ locale: 'en', translations: { locale: 'en', texts: {} } }),
);

beforeEach(() => {
    outside.slots.length = 0;
    outside.kept.clear();
    outside.url = '/games/four-fevers/how-to-play/match';
    key = null;
    focused = [];
    nextFrame = null;
    vi.useFakeTimers();

    class FakeElement {
        isConnected = true;

        constructor(private name: string) {}

        getClientRects = () => [{}];
        focus = () => focused.push(this.name);
    }

    vi.stubGlobal('Element', FakeElement);
    vi.stubGlobal('HTMLElement', FakeElement);
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    vi.stubGlobal('requestAnimationFrame', (run: () => void) => {
        nextFrame = run;

        return 1;
    });
    vi.stubGlobal('cancelAnimationFrame', () => {
        nextFrame = null;
    });
    vi.stubGlobal('document', {
        hidden: false,
        activeElement: null,
        addEventListener: () => {},
        removeEventListener: () => {},
        querySelector: () => null,
        getElementById: () => null,
        querySelectorAll: (selector: string) =>
            selector.startsWith('#') || /button|:not/.test(selector)
                ? [new FakeElement(selector)]
                : (parts === undefined ? [] : select(parts, selector)).map(
                      (node) => ({
                          setAttribute: (name: string, value: string) => {
                              node.props[name] = value;
                          },
                          removeAttribute: (name: string) => {
                              delete node.props[name];
                          },
                      }),
                  ),
    });
    render();
});

afterEach(() => {
    leave();
    vi.unstubAllGlobals();
    vi.useRealTimers();
});

describe('the guide', () => {
    it.each<Way>([
        { through: 'map', hasList: true },
        { through: 'map', hasList: false },
        { through: 'Cities', hasList: true },
        { through: 'Cities', hasList: false },
    ])(
        'is played to its end by pressing only what is marked: %j',
        async (way) => {
            const steps = [step()];

            while (step() !== 12) {
                expect(steps.length).toBeLessThan(40);
                await pressMarked(way);
                steps.push(step());
            }

            expect([...new Set(steps)]).toEqual([
                1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12,
            ]);
            expect(table.match.cured).toEqual(['glass']);
            expect(textOf(parts)).toContain('You found a cure!');
            expect(marked()).toEqual([]);
            expect(server.requests).toEqual([]);
        },
    );

    it('rings only the city to go to, and marks "Cities" for the keyboard', async () => {
        await playTo(2);

        expect(
            find('[data-ring-of]').map(({ props: has }) => has['data-ring-of']),
        ).toEqual(['rotterdam']);
        expect(marked().map(textOf)).toEqual(['', 'Cities']);
    });

    it('answers another move with a hint, sends nothing, and leads back from there', async () => {
        await playTo(2);
        await press(find('[data-cities]')[0]);
        await press(find('[data-city-row="helsinki"]')[0]);
        await press(button('Go there'));

        expect(step()).toBe(2);
        expect(table.match.version).toBe(1);
        expect(hint()).toBe('Go to Rotterdam this time.');
        expect(server.requests).toEqual([]);
        expect(marked().map(({ props: has }) => Object.keys(has))).toEqual([
            expect.arrayContaining(['data-close']),
        ]);

        await playTo(3);
        expect(hint()).toBe('');
    });

    it('reads the hint out again after the same wrong press', async () => {
        const keyOfHint = () =>
            (find('[data-hint]')[0].children[0] as Drawn).key;

        await playTo(2);
        await press(find('[data-cities]')[0]);
        await press(find('[data-city-row="helsinki"]')[0]);
        await press(button('Go there'));

        const first = keyOfHint();

        await press(button('Go there'));

        expect(hint()).toBe('Go to Rotterdam this time.');
        // A screen reader says nothing of a text that stays, so it has to be a new element.
        expect(keyOfHint()).not.toBe(first);
    });

    it('marks the cross of a sheet that is not on the way', async () => {
        await playTo(3);
        await press(find('[data-cities]')[0]);

        expect(marked()).toEqual(find('[role="dialog"] [data-close]'));
        await playTo(4);
    });

    it('marks a card that was put back for the cure', async () => {
        await playTo(11);
        await press(marked()[0]);
        await press(find('[data-hand-card="riga"]')[0]);

        expect(marked()).toEqual(find('[data-hand-card="riga"]'));
        await playTo(12);
    });

    it('takes no move before the text is read, and says so', async () => {
        await playTo(10);
        await press(find('[data-row="cure"]')[0]);
        await press(button('Use these 4 cards'));

        expect(step()).toBe(10);
        expect(hint()).toBe('Read this first, and then press Next.');
    });

    it('never goes on by itself', async () => {
        for (const waiting of [7, 8, 9]) {
            await playTo(waiting);
            await vi.advanceTimersByTimeAsync(60_000);
            render();

            expect(step()).toBe(waiting);
        }

        expect(textOf(parts)).not.toContain('second');
    });

    it('counts a double press once', async () => {
        await playTo(9);

        const [next] = marked();

        await press(next);
        (marked()[0].props.onClick as () => void)();
        render();

        expect(step()).toBe(10);
    });

    it('moves the focus to the text of each new step, and not between the two presses of one', async () => {
        await playTo(7);
        expect(focused.at(-1)).toBe('#coach-text');

        focused = [];
        await pressMarked(USUAL);
        expect(step()).toBe(7);
        expect(focused).not.toContain('#coach-text');
    });

    it('starts again from the menu with the first board, and nothing open', async () => {
        await playTo(5);
        await press(marked()[0]);
        expect(find('[data-slip]')).toHaveLength(1);

        focused = [];
        await press(button('Start again'));

        expect(step()).toBe(1);
        expect(table.match.version).toBe(1);
        expect(find('[data-slip]')).toEqual([]);
        expect(focused).toContain('#coach-text');
    });

    it('starts again when the back button brings the page back', async () => {
        await playTo(5);
        leave();
        outside.slots.length = 0;
        key = null;
        render();

        expect(step()).toBe(1);
        expect(table.match.version).toBe(1);
    });
});

describe('the ways out', () => {
    const linkOf = (text: string) => {
        const { href } = all(parts).find(
            (node) => node.type === 'a' && textOf(node) === text,
        )!.props as { href: string | { url: string } };

        return typeof href === 'string' ? href : href.url;
    };

    it.each([
        ['', '/games/four-fevers/how-to-play'],
        [
            '?from=%2Fgames%2Ffour-fevers%2Fmatches%2Fm1',
            '/games/four-fevers/matches/m1',
        ],
        [
            '?from=https%3A%2F%2Fevil.example%2Fx',
            '/games/four-fevers/how-to-play',
        ],
    ])('"Leave guide" with "%s" goes to %s', (query, target) => {
        outside.url += query;
        render();

        expect(linkOf('Leave guide')).toBe(target);
    });

    it('at the end are a real match, the guide again and the rules, which keep the way back', async () => {
        outside.url += '?from=%2Fa&room=1';
        await playTo(12);

        expect(linkOf('Start a real match')).toBe('/games/four-fevers/play');
        expect(linkOf('The rules')).toBe(
            '/games/four-fevers/how-to-play?from=%2Fa&room=1',
        );

        await press(button('Play again'));
        expect(step()).toBe(1);
    });
});
