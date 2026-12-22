import { expect, it } from 'vite-plus/test';
import { profilePath } from './visibility';

it('links a profile, with a game only when one is given', () => {
    expect(profilePath('Åsa')).toBe('/players/%C3%85sa');
    expect(profilePath('Åsa', 'destination-goteborg')).toBe(
        '/players/%C3%85sa?game=destination-goteborg',
    );
});
