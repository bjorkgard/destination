import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vite-plus/test';
import { PaperPanel } from './paper-panel';
import type { PaperPanelProps } from './paper-panel';

function markup(props: PaperPanelProps): string {
    return renderToStaticMarkup(createElement(PaperPanel, props));
}

it('is on the page for a screen reader only while it is open', () => {
    expect(markup({ children: 'Rules' })).not.toContain('hidden=""');
    expect(markup({ children: 'Rules', isOpen: false })).toContain('hidden=""');
});

it('stands still when it is open from the start', () => {
    expect(markup({ children: 'Rules' })).not.toContain('starting:');
    expect(markup({ children: 'Rules', isOpen: false })).toContain('starting:');
});

it('does not compile in combinations that cannot be', () => {
    // @ts-expect-error A panel is closed with isOpen, so that the two never disagree.
    const both: PaperPanelProps = { isOpen: true, hidden: true };

    expect(both).toBeDefined();
});
