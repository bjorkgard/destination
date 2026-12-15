import { describe, expect, it, vi } from 'vitest';
import { reloadIfGated } from './gate';

describe('reloadIfGated', () => {
    it('reloads the page on 401, so that the gate sends the person to the password page', () => {
        const reload = vi.fn();

        expect(reloadIfGated(401, reload)).toBe(true);
        expect(reload).toHaveBeenCalledOnce();
    });

    it.each([200, 403, 404, 409, 419, 429, 500])(
        'leaves %i to the caller',
        (status) => {
            const reload = vi.fn();

            expect(reloadIfGated(status, reload)).toBe(false);
            expect(reload).not.toHaveBeenCalled();
        },
    );
});
