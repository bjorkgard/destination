import { describe, expect, it } from 'vite-plus/test';
import { cn } from './utils';

describe('cn', () => {
    it('keeps a text style beside a text colour', () => {
        expect(cn('text-display', 'text-ink')).toBe('text-display text-ink');
    });

    it('keeps the last of two text styles', () => {
        expect(cn('text-display', 'text-body')).toBe('text-body');
    });

    it('knows the radii and the shadows of the table', () => {
        expect(cn('rounded-md', 'rounded-enamel')).toBe('rounded-enamel');
        expect(cn('shadow-xs', 'shadow-raised')).toBe('shadow-raised');
    });

    it('lets a ring given by the caller replace the focus ring', () => {
        expect(
            cn('focus-visible:focus-table', 'focus-visible:ring-[3px]'),
        ).toBe('focus-visible:ring-[3px]');
    });

    it('keeps the focus ring beside a ring colour alone', () => {
        const classes = 'focus-visible:focus-table focus-visible:ring-ring';

        expect(cn(classes)).toBe(classes);
    });
});
