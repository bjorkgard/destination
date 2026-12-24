// Added by /gstack-ship coverage audit.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vite-plus/test';
import PasskeyVerify from './passkey-verify';

const { passkey } = vi.hoisted(() => ({ passkey: { state: {} } }));

vi.mock('@inertiajs/react', () => ({ router: {} }));
vi.mock('@laravel/passkeys/react', () => ({
    usePasskeyVerify: () => passkey.state,
}));

const render = (state: object) => {
    passkey.state = { isSupported: true, isLoading: false, ...state };

    return renderToStaticMarkup(createElement(PasskeyVerify));
};

// Value: protects=a passkey failure is announced, the busy button keeps its name, and nothing shows without support;
// fails_when=role=alert goes, a loading label replaces the name, or the support guard goes; why_new=no test renders
// this component; seam=none; no_claim=the browser's passkey dialog (hook mocked)
it('announces a failure, keeps its name while busy, and hides without support', () => {
    expect(render({ error: 'Not allowed' })).toMatch(
        /<p[^>]*role="alert".*Not allowed/,
    );
    expect(render({})).not.toContain('role="alert"');
    expect(render({ isLoading: true })).toContain('Sign in with a passkey');
    expect(render({ isSupported: false })).toBe('');
});
