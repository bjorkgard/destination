import { describe, expect, it } from 'vite-plus/test';
import { initialOf } from './player';

describe('initialOf', () => {
    it('gives the first letter of a handle in capitals', () => {
        expect(initialOf('åsa')).toBe('Å');
        expect(initialOf('Pär')).toBe('P');
        expect(initialOf('007')).toBe('0');
    });

    it('gives a question mark before anything is typed', () => {
        expect(initialOf('')).toBe('?');
        expect(initialOf('  ')).toBe('?');
    });
});
