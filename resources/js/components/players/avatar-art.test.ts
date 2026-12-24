import { expect, it } from 'vite-plus/test';
import { avatarArt } from './avatar-art';

const all = {
    './avatars/meeple.svg': '/meeple.svg',
    '../../games/harbour-lights/avatars/beacon.svg': '/beacon.svg',
};

it('gives the address of a general avatar and of one from a game', () => {
    expect(avatarArt('general/meeple', all)).toBe('/meeple.svg');
    expect(avatarArt('harbour-lights/beacon', all)).toBe('/beacon.svg');
});

it.each([null, '', 'meeple', 'general/beacon', 'harbour-lights/meeple'])(
    'gives nothing for %j',
    (key) => {
        expect(avatarArt(key, all)).toBeNull();
    },
);

it('finds the real files of the platform and of a game', () => {
    expect(avatarArt('general/meeple')).toContain('/meeple.svg');
    expect(avatarArt('destination-goteborg/crane')).toContain('/crane.svg');
});
