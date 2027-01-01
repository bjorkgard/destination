import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, describe, expect, it } from 'vite-plus/test';
import { setLocaleFrom } from '@/lib/i18n';
import { rows } from '../lib/choices';
import { saved } from '../lib/saved.test-helper';
import type { Match } from '../types';
import { ActionRows, Actions } from './actions';
import { Turn } from './turn';

beforeAll(() =>
    setLocaleFrom({ locale: 'en', translations: { locale: 'en', texts: {} } }),
);

function turn(
    name: string,
    changes: Partial<Match> = {},
    sending: number | null = null,
): string {
    const { match, rules } = saved(name, changes);

    return renderToStaticMarkup(
        createElement(Turn, {
            match,
            rules,
            picked: null,
            onPick: () => {},
            onDraw: () => {},
            onTakeBack: () => {},
            sending,
            onOpenSince: () => {},
        }),
    );
}

const buttonsOf = (html: string) =>
    [...html.matchAll(/<button.*?<\/button>/g)].map(([button]) =>
        button.replaceAll(/<[^>]*>/g, ''),
    );

/** The step that is marked. */
const currentStep = (html: string) =>
    /<li aria-current="step"(.*?)<\/li>/
        .exec(html)?.[1]
        .replaceAll(/^[^>]*>|<[^>]*>/g, '');

describe('the turn', () => {
    it('is a group with the three steps, and marks the one now', () => {
        const html = turn('start', { infectionRate: 3 });

        expect(html).toContain('<section aria-label="The turn"');
        expect([...html.matchAll(/<li/g)]).toHaveLength(3);
        expect(currentStep(html)).toMatch(/^Actions/);
        expect(currentStep(turn('draw'))).toMatch(/^Draw 2/);
        expect(currentStep(turn('chain-of-outbreaks'))).toMatch(/^Spread/);
    });

    it('has the buttons of the step, and none while others play', () => {
        const buttonsOfStep = (name: string) =>
            buttonsOf(
                turn(name).replaceAll(
                    /<button[^>]*data-since.*?<\/button>/g,
                    '',
                ),
            );

        expect(buttonsOfStep('start')).toEqual(['Actions', 'End actions']);
        expect(buttonsOfStep('draw')).toEqual(['Draw 2 cards']);
        expect(buttonsOfStep('turn-of-bot')).toEqual([]);
        expect(buttonsOfStep('won')).toEqual([]);
    });

    it('has "Take back" after the button of the step, only while the server allows it', () => {
        const last = (name: string) => buttonsOf(turn(name)).at(-1);

        expect(last('two-actions')).toBe('Take back');
        // The mark that keeps the focus after a move off it.
        expect(turn('two-actions')).toMatch(
            /<button[^>]*data-take-back(?:(?!<\/button>).)*Take back/,
        );
        expect(last('before-the-draw')).toBe('Take back');
        expect(last('start')).toBe('End actions');
        expect(last('draw')).toBe('Draw 2 cards');
        // A shared card gave an eighth: neither to end nor to draw is possible.
        expect(
            buttonsOf(
                turn('over-the-limit', {
                    legalActions: [{ kind: 'take_back' }],
                }),
            ).at(-1),
        ).toBe('Take back');
    });

    it('is busy with the move that is being sent, and the other button waits', () => {
        const place = (kind: string) =>
            saved('before-the-draw').match.legalActions.findIndex(
                (action) => action.kind === kind,
            );
        const busy = (sending: number) =>
            [
                ...turn('before-the-draw', {}, sending).matchAll(
                    /<button.*?<\/button>/g,
                ),
            ]
                .filter(([button]) => button.includes('aria-label="Loading"'))
                .map(([button]) => button.replaceAll(/<[^>]*>/g, ''));

        expect(busy(place('take_back'))).toEqual(['Take back']);
        expect(busy(place('go_on'))).toEqual(['Draw 2 cards']);
        expect(
            turn('before-the-draw', {}, place('go_on')).match(
                /aria-disabled="true"/g,
            ),
        ).toHaveLength(2);
    });

    it('has a check mark before each finished step, and says it', () => {
        const done = (name: string) =>
            [...turn(name).matchAll(/<li.*?<\/li>/g)].map(([step]) => [
                step.includes('data-done'),
                step.includes('(done)'),
            ]);
        const [yes, no] = [
            [true, true],
            [false, false],
        ];

        expect(done('two-actions')).toEqual([no, no, no]);
        expect(done('draw')).toEqual([yes, no, no]);
        expect(done('chain-of-outbreaks')).toEqual([yes, yes, no]);
    });

    it('opens the sheet with the turn from the rings, in every turn', () => {
        for (const name of ['start', 'draw', 'turn-of-bot', 'won']) {
            expect(turn(name)).toMatch(
                /<button[^>]*aria-label="Actions( \(done\))?\. This turn"/,
            );
        }
    });

    it('fills a ring for each action that is taken', () => {
        const rings = (name: string) =>
            [
                ...turn(name)
                    .replace(/<button(?![^>]*data-since).*?<\/button>/, '')
                    .matchAll(/data-ring="(\w+)"/g),
            ]
                .slice(0, 4)
                .map(([, state]) => state)
                .join(' ');

        expect(rings('start')).toBe('left left left left');
        expect(rings('two-actions')).toBe('taken taken left left');
        // Stopped after two: no action is left, but those that were not taken stay empty.
        expect(rings('before-the-draw')).toBe('taken taken left left');
    });

    it('says when the fevers do not spread', () => {
        expect(turn('start', { quietNights: 1 })).toContain('No spread');
    });
});

describe('the list of actions', () => {
    const actions = (name: string) =>
        renderToStaticMarkup(
            createElement(Actions, {
                table: saved(name),
                picked: null,
                onPick: () => {},
            }),
        );

    it('is a group of rows, and one that cannot be used says why', () => {
        const html = actions('start');
        const rows = [...html.matchAll(/<button.*?<\/button>/g)].map(
            ([row]) => row,
        );

        expect(html).toContain('<section aria-label="What you can do now"');
        expect(rows).toHaveLength(5);

        const disabled = rows.filter((row) =>
            row.includes('aria-disabled="true"'),
        );

        expect(disabled.length).toBeGreaterThan(0);

        for (const row of disabled) {
            // A sign and a reason, not only grey.
            expect(row).toContain('<svg');
            expect(row).toMatch(/<\/span><span[^>]*>[^<]+</);
        }

        expect(html).toContain('There is one here already');
    });

    it.each([
        ['on the table', false],
        ['on the slip', true],
    ])(
        'has the look of a button only where a row can be used, %s',
        (_, isSlip) => {
            const looks = [
                ...renderToStaticMarkup(
                    createElement(ActionRows, {
                        list: rows(saved('start')),
                        picked: null,
                        isSlip,
                        onPick: () => {},
                    }),
                ).matchAll(/<button[^>]*>/g),
            ].map(([row]) => ({
                isUsable: !row.includes('aria-disabled="true"'),
                hasEdge: /\bborder-(key|dashed)\b/.test(row),
                hasGround: /\sbg-/.test(row),
                hasShadow: row.includes('shadow-rest'),
                isGrey: row.includes('text-ink-soft'),
                hasRing: row.includes('focus-visible:focus-table'),
            }));

            expect(new Set(looks.map(({ isUsable }) => isUsable)).size).toBe(2);

            for (const { isUsable, ...look } of looks) {
                expect(look).toEqual({
                    hasEdge: isUsable,
                    hasGround: isUsable,
                    hasShadow: isUsable,
                    isGrey: !isUsable,
                    hasRing: true,
                });
            }
        },
    );

    it('is always in the same order, whatever can be used', () => {
        const order = (name: string) =>
            [...actions(name).matchAll(/data-row="(\w+)"/g)].map(
                ([, row]) => row,
            );

        expect(order('start')).toEqual([
            'treat',
            'share',
            'move',
            'build',
            'cure',
        ]);
        expect(order('operations-expert')).toEqual([
            'treat',
            'share',
            'role',
            'move',
            'build',
            'cure',
        ]);
    });

    it('is empty while others play', () => {
        expect(actions('turn-of-bot')).toBe('');
    });
});
