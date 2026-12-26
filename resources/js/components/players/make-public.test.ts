import { createElement } from 'react';
import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, beforeEach, expect, it, vi } from 'vite-plus/test';
import type { TactileButtonProps } from '@/components/table/tactile-button';
import type { useVisit, VisitError } from '@/hooks/use-visit';
import { setLocaleFrom } from '@/lib/i18n';
import { update } from '@/routes/profile-visibility';
import { MakePublic } from './make-public';

type Visit = ReturnType<typeof useVisit>;

const { fake, buttons } = vi.hoisted(() => ({
    fake: {
        visit: vi.fn(),
        clearError: vi.fn(),
        pending: null as string | null,
        error: null as VisitError | null,
    },
    buttons: [] as { children?: ReactNode; onClick?: () => void }[],
}));

vi.mock('@/hooks/use-visit', () => ({
    useVisit: () => fake as unknown as Visit,
}));

vi.mock('@inertiajs/react', () => ({
    usePage: () => ({
        props: {
            auth: { user: { handle: 'sven', profile_is_public: false } },
        },
    }),
}));

// The sheet is closed until it is pressed, and a portal needs a page. Here it is open and drawn in place.
vi.mock('@radix-ui/react-dialog', async (importOriginal) => {
    const actual =
        await importOriginal<typeof import('@radix-ui/react-dialog')>();

    return {
        ...actual,
        Portal: ({ children }: { children: ReactNode }) => children,
        Root: (props: Parameters<typeof actual.Root>[0]) =>
            createElement(actual.Root, { ...props, open: true }),
    };
});

vi.mock('@/components/table/tactile-button', async (importOriginal) => {
    const actual =
        await importOriginal<
            typeof import('@/components/table/tactile-button')
        >();

    return {
        ...actual,
        TactileButton: (props: TactileButtonProps) => {
            buttons.push(props as (typeof buttons)[number]);

            return createElement(actual.TactileButton, props);
        },
    };
});

beforeAll(() =>
    setLocaleFrom({ locale: 'en', translations: { locale: 'en', texts: {} } }),
);

beforeEach(() => {
    vi.clearAllMocks();
    fake.error = null;
    buttons.length = 0;
});

const render = () => renderToStaticMarkup(createElement(MakePublic));

it('says what becomes visible before anything changes', () => {
    const html = render();

    expect(html).toContain('Show your profile to others?');
    expect(html).toContain('Anyone with the link can see:');
    expect(html).toContain('Nobody sees:');
    expect(html).toContain('>Not now<');
    expect(fake.visit).not.toHaveBeenCalled();
});

it('makes the profile public only on its button', () => {
    render();
    buttons.find(({ children }) => children === 'Make public')!.onClick!();

    expect(fake.visit).toHaveBeenCalledExactlyOnceWith('public', update(), {
        data: { profile_is_public: true },
        preserveScroll: true,
    });
});

it('says that the profile is still private when it could not be changed', () => {
    fake.error = { kind: 'offline' };

    expect(render()).toContain('Your profile is still private.');
});
