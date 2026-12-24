import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vite-plus/test';
import { PlayerAvatar } from './avatar';

const disc = (avatar: string | null) =>
    /<span.*<\/span>/.exec(
        renderToStaticMarkup(
            createElement(PlayerAvatar, { handle: 'anna', avatar }),
        ),
    )?.[0];

it('lays the picture over the whole disc and its letter', () => {
    expect(disc('general/meeple')).toMatch(
        /^<span[^>]* class="relative [^>]*>A<span class="absolute inset-0 [^"]*" style="background-image:url\(&quot;[^"]*\/meeple\.svg[^"]*&quot;\)"><\/span><\/span>$/,
    );
});

it.each([null, 'gone-game/token'])('shows only the letter for %j', (avatar) => {
    expect(disc(avatar)).toMatch(/^<span[^>]*>A<\/span>$/);
});
