import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, describe, expect, it } from 'vite-plus/test';
import { setLocaleFrom } from '@/lib/i18n';
import { saved } from '../lib/saved.test-helper';
import type { Match } from '../types';
import { Actions } from './actions';
import { Turn } from './turn';

beforeAll(() =>
    setLocaleFrom({ locale: 'en', translations: { locale: 'en', texts: {} } }),
);

function turn(name: string, changes: Partial<Match> = {}): string {
    const { match, rules } = saved(name, changes);

    return renderToStaticMarkup(
        createElement(Turn, {
            match,
            rules,
            picked: null,
            onPick: () => {},
            onDraw: () => {},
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

    it('opens what has happened since the last move from the rings, in every turn', () => {
        for (const name of ['start', 'draw', 'turn-of-bot', 'won']) {
            expect(turn(name)).toMatch(
                /<button[^>]*aria-label="Actions\. Since your last move"/,
            );
        }
    });

    it('fills a ring for each action that is taken', () => {
        const rings = (changes: Partial<Match>) =>
            [...turn('turn-of-bot', changes).matchAll(/data-ring="(\w+)"/g)]
                .map(([, state]) => state)
                .join(' ');

        expect(rings({ actionsLeft: 3 })).toBe('taken left left left');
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

    it('is empty while others play', () => {
        expect(actions('turn-of-bot')).toBe('');
    });
});
