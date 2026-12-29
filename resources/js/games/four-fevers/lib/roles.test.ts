import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vite-plus/test';
import { setLocaleFrom } from '@/lib/i18n';
import { ROLES, abilitiesOf } from './roles';

afterEach(() => setLocaleFrom({ locale: 'en' }));
setLocaleFrom({ locale: 'en' });

describe('the seven roles', () => {
    // Section 11 of docs/rules.md: R11.1 and R11.2, R11.3 and R11.4, and so on.
    it.each([
        ['contingency-planner', ['action', 'always']],
        ['dispatcher', ['action', 'action']],
        ['medic', ['change', 'always', 'always']],
        ['operations-expert', ['change', 'action']],
        ['quarantine-specialist', ['always']],
        ['researcher', ['change']],
        ['scientist', ['change']],
    ] as const)('%s has its abilities, each with its mark', (role, kinds) => {
        expect(abilitiesOf(role).map(({ kind }) => kind)).toEqual(kinds);
    });

    it('are all there, with a text of their own in both languages', () => {
        const read = () =>
            ROLES.flatMap((role) => abilitiesOf(role).map(({ text }) => text));
        const english = read();

        setLocaleFrom({
            locale: 'sv',
            translations: {
                locale: 'sv',
                texts: JSON.parse(readFileSync('lang/sv.json', 'utf8')),
            },
        });

        const swedish = read();

        expect(ROLES).toHaveLength(7);
        expect(new Set(english).size).toBe(12);
        swedish.forEach((text, index) => {
            expect(text).not.toBe('');
            expect(text).not.toBe(english[index]);
        });
    });
});
