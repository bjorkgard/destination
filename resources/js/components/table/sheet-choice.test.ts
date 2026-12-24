import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, expect, it, vi } from 'vite-plus/test';
import type { ToggleGroup as Group } from '@/components/ui/toggle-group';
import { SheetChoice } from './sheet-choice';

const { group } = vi.hoisted(() => ({
    group: { press: (_value: string) => {} },
}));

/** The real group, which also tells here what a press sends. */
vi.mock('@/components/ui/toggle-group', async (importOriginal) => {
    const actual =
        await importOriginal<typeof import('@/components/ui/toggle-group')>();

    return {
        ...actual,
        ToggleGroup: (props: Parameters<typeof Group>[0]) => {
            group.press = props.onValueChange as typeof group.press;

            return createElement(actual.ToggleGroup, props);
        },
    };
});

const chosen: string[] = [];

beforeEach(() => {
    chosen.length = 0;
});

const Sun = () => createElement('svg', { 'data-icon': 'sun' });

const render = (value: 'sv' | 'en') =>
    renderToStaticMarkup(
        createElement(SheetChoice<'sv' | 'en'>, {
            label: 'Language',
            value,
            options: [
                { value: 'sv', label: 'Svenska', lang: 'sv' },
                { value: 'en', label: 'English', icon: Sun },
            ],
            onChange: (next) => chosen.push(next),
        }),
    );

const buttons = (html: string) => html.match(/<button.*?<\/button>/gs)!;

it('says which option is chosen to a screen reader and with a check mark', () => {
    const [swedish, english] = buttons(render('sv'));

    expect(swedish).toContain('aria-checked="true"');
    expect(swedish).toContain('lucide-check');
    expect(english).toContain('aria-checked="false"');
    expect(english).not.toContain('lucide-check');
});

it('names the group, and gives an option its icon and its language', () => {
    const html = render('en');
    const [swedish, english] = buttons(html);

    expect(html).toMatch(
        /^<div[^>]* role="radiogroup"[^>]*aria-label="Language"/,
    );
    expect(swedish).toContain('lang="sv"');
    expect(swedish).not.toContain('data-icon');
    expect(english).toContain('data-icon="sun"');
    expect(english).not.toContain('lang=');
});

it('sends another option, and nothing when the chosen one is pressed', () => {
    render('sv');
    group.press('en');
    // What the group sends when the chosen one is let go.
    group.press('');

    expect(chosen).toEqual(['en']);
});
