import { createElement } from 'react';
import type { ComponentProps, ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vite-plus/test';
import { SheetDialog, SheetDialogContent } from './sheet-dialog';

const { content } = vi.hoisted(() => ({
    content: {
        props: {} as { onInteractOutside?: (event: Event) => void },
    },
}));

/** A static render has no portal, so the sheet is drawn in its place. */
vi.mock('@radix-ui/react-dialog', async (importOriginal) => {
    const actual =
        await importOriginal<typeof import('@radix-ui/react-dialog')>();

    return {
        ...actual,
        Portal: ({ children }: { children: ReactNode }) => children,
        Content: (props: ComponentProps<typeof actual.Content>) => {
            content.props = props as typeof content.props;

            return createElement(actual.Content, props);
        },
    };
});

const render = (
    props: Partial<ComponentProps<typeof SheetDialogContent>> = {},
) =>
    renderToStaticMarkup(
        createElement(
            SheetDialog,
            { open: true },
            createElement(
                SheetDialogContent,
                { title: 'Delete account', ...props },
                createElement('button', null, 'Delete'),
            ),
        ),
    );

const pressOutside = () => {
    const event = new Event('interact', { cancelable: true });
    content.props.onInteractOutside?.(event);

    return event;
};

// Radix points the dialog at both once they are mounted, which a static render never reaches.
it('has its title as heading, and a description only when it is given', () => {
    expect(render()).toMatch(/<h2 [^>]*>Delete account<\/h2>/);
    expect(render()).not.toContain('<p ');
    expect(render({ description: 'This cannot be undone.' })).toMatch(
        /<p [^>]*>This cannot be undone\.<\/p>/,
    );
});

it('has a title that a script can give the focus, but not Tab', () => {
    expect(render()).toMatch(/<h2 [^>]*tabindex="-1"/);
});

it('has a named close button of 44 px, after what it holds', () => {
    const buttons = render().match(/<button.*?<\/button>/gs)!;

    expect(buttons).toHaveLength(2);
    expect(buttons[0]).toContain('Delete');
    expect(buttons[1]).toMatch(/class="[^"]*\bsize-11\b/);
    expect(buttons[1]).toContain('>Close</span>');
});

it('closes on a press outside, unless something typed would be lost', () => {
    render();
    expect(pressOutside().defaultPrevented).toBe(false);

    render({ closesOnOutsidePress: false });
    expect(pressOutside().defaultPrevented).toBe(true);
});
