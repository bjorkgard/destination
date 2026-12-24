import { createElement } from 'react';
import type { ComponentProps, FunctionComponent, ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, expect, it, vi } from 'vite-plus/test';
import HandleController from '@/actions/App/Http/Controllers/Settings/HandleController';
import ProfileController from '@/actions/App/Http/Controllers/Settings/ProfileController';
import ProfileVisibilityController from '@/actions/App/Http/Controllers/Settings/ProfileVisibilityController';
import PasskeyItem from '@/components/passkey-item';
import TwoFactorRecoveryCodes from '@/components/two-factor-recovery-codes';
import TwoFactorSetupModal, {
    CodeStep,
} from '@/components/two-factor-setup-modal';
import SettingsLayout, { litTopic } from '@/layouts/settings/layout';
import { edit as editAppearance } from '@/routes/appearance';
import { edit as editProfile } from '@/routes/profile';
import { edit as editSecurity } from '@/routes/security';
import { disable } from '@/routes/two-factor';
import { send } from '@/routes/verification';
import Appearance from './settings/appearance';
import Profile from './settings/profile';
import Security from './settings/security';

type FormProps = {
    action: string;
    onStart?: (visit: object) => void;
    onSuccess?: () => void;
    transform?: (data: object) => object;
};

type SheetProps = {
    onInteractOutside?: (event: Event) => void;
    onCloseAutoFocus?: (event: Event) => void;
};

const { page, server, dialogs, forms, sheets, clearHistory } = vi.hoisted(
    () => ({
        /** What each sheet above the table was given. */
        sheets: [] as SheetProps[],
        /** What each form on the page was given, in the order they were drawn. */
        forms: [] as FormProps[],
        clearHistory: vi.fn(),
        /** How the server left every form. */
        server: { errors: {} as Record<string, string>, hasSaved: false },
        dialogs: { areOpen: false },
        page: {
            url: '',
            component: '',
            props: {
                locale: 'en',
                auth: {
                    user: {
                        name: 'Anna Andersson',
                        handle: 'Anna',
                        email: 'anna@example.com',
                        email_verified_at: '2026-12-01T12:00:00.000000Z' as
                            | string
                            | null,
                        avatar: null,
                        profile_is_public: false,
                    },
                },
            },
        },
    }),
);

vi.mock('@inertiajs/react', async () => {
    const { createElement: element } = await import('react');

    return {
        Form: ({
            children,
            errorBag,
            ...props
        }: FormProps & {
            children: (form: object) => ReactNode;
            errorBag?: string;
        }) => {
            forms.push(props);

            return element(
                'form',
                { 'data-bag': errorBag },
                children({
                    errors: server.errors,
                    processing: false,
                    recentlySuccessful: server.hasSaved,
                }),
            );
        },
        Head: () => null,
        Link: ({ href, ...props }: { href: string | { url: string } }) =>
            element('a', {
                href: typeof href === 'string' ? href : href.url,
                ...props,
            }),
        router: { on: () => () => {}, clearHistory },
        usePage: () => page,
        useHttp: () => ({}),
    };
});

vi.mock('@laravel/passkeys/react', () => ({
    usePasskeyRegister: () => ({ isSupported: false }),
}));

/** A static render has no portal, and presses nothing that opens a sheet above the table. */
vi.mock('@radix-ui/react-dialog', async (importOriginal) => {
    const { createElement: element } = await import('react');
    const actual =
        await importOriginal<typeof import('@radix-ui/react-dialog')>();

    return {
        ...actual,
        Portal: ({ children }: { children: ReactNode }) => children,
        Content: (props: ComponentProps<typeof actual.Content>) => {
            sheets.push(props as SheetProps);

            return element(actual.Content, props);
        },
        Root: (props: ComponentProps<typeof actual.Root>) =>
            element(actual.Root, { open: dialogs.areOpen, ...props }),
    };
});

/** A static render never measures the lamp, so the table tells here where it is aimed. */
vi.mock('@/components/table/table-surface', async () => {
    const { createElement: element } = await import('react');

    return {
        TableSurface: ({
            lamp,
            material,
            children,
        }: {
            lamp: { target: string; pool: string };
            material: string;
            children: ReactNode;
        }) =>
            element(
                'main',
                { 'data-aim': `${lamp.target} ${lamp.pool} ${material}` },
                children,
            ),
    };
});

beforeEach(() => {
    server.errors = {};
    server.hasSaved = false;
    dialogs.areOpen = false;
    page.props.auth.user.email = 'anna@example.com';
    page.props.auth.user.email_verified_at = '2026-12-01T12:00:00.000000Z';
    page.props.auth.user.profile_is_public = false;
    forms.length = 0;
    sheets.length = 0;
    clearHistory.mockReset();
});

afterEach(() => {
    vi.unstubAllGlobals();
});

function render<Props extends object>(
    url: string,
    content: FunctionComponent<Props>,
    props: Props,
): string {
    page.url = url;
    page.component = url.slice(1);

    return renderToStaticMarkup(
        createElement(SettingsLayout, null, createElement(content, props)),
    );
}

const profile = (handleChangeableOn: string | null = null) =>
    render(editProfile.url(), Profile, {
        mustVerifyEmail: true,
        handleChangeableOn,
        avatars: [{ value: 'general/meeple', label: 'Meeple' }],
    });
const security = () =>
    render(editSecurity.url(), Security, {
        passwordRules: '',
        canManageTwoFactor: true,
        canManagePasskeys: true,
    });
const appearance = () => render(editAppearance.url(), Appearance, {});

const topics = (html: string) =>
    [...html.matchAll(/data-lamp="([^"]+)"/g)].map(([, name]) => name);

it.each([
    ['profile', () => profile(), 'Profile settings', 5],
    ['security', security, 'Security settings', 3],
    ['appearance', appearance, 'Appearance and language', 2],
])(
    'lays the topics of %s on the plain table, with the lamp on the first',
    (_name, draw, title, count) => {
        const html = draw();
        const names = topics(html);

        expect(names).toHaveLength(count);
        expect(new Set(names).size).toBe(count);
        expect(html).toContain(`data-aim="${names[0]} area plain"`);
        expect(html.match(/<h1/g)).toHaveLength(1);
        expect(html).toMatch(
            new RegExp(`<h1[^>]*tabindex="-1"[^>]*>${title}<`),
        );
    },
);

it('names each topic by its heading, which can take the focus', () => {
    const sections = [
        ...appearance().matchAll(
            /<section[^>]*aria-labelledby="([^"]+)".*?<h2([^>]*)>([^<]*)</gs,
        ),
    ];

    expect(sections.map(([, , , title]) => title)).toEqual([
        'Appearance settings',
        'Language',
    ]);

    for (const [, id, heading] of sections) {
        expect(heading).toContain(`id="${id}"`);
        expect(heading).toContain('tabindex="-1"');
    }
});

it.each([
    ['Profile', () => profile()],
    ['Security', security],
    ['Appearance and language', appearance],
])('marks %s as the current page in the menu, and no other', (name, draw) => {
    const menu = /<nav.*?<\/nav>/s.exec(draw())![0];
    const current = menu.match(/<a [^>]*aria-current="page"[^>]*>.*?<\/a>/gs);

    expect(menu.match(/<a /g)).toHaveLength(3);
    expect(current).toHaveLength(1);
    expect(current![0]).toContain(name);
    expect(current![0]).toContain('bg-enamel-white');
});

/** What a focused element answers when it is asked which topic it lies in. */
const focused = (topic: string | null) =>
    ({
        closest: (selector: string) =>
            topic === null || selector !== '[data-lamp]'
                ? null
                : { getAttribute: () => topic },
    }) as unknown as Element;

it('moves the lamp to the topic that has the focus, and leaves it for a focus elsewhere', () => {
    expect(litTopic(focused('language'), 'appearance')).toBe('language');
    expect(litTopic(focused(null), 'language')).toBe('language');
    expect(litTopic(focused(null), null)).toBeNull();
});

it('says which appearance and which language are chosen', () => {
    const chosen = appearance().match(
        /<button[^>]*aria-checked="true"[^>]*>.*?<\/button>/gs,
    )!;

    expect(chosen).toHaveLength(2);
    expect(chosen[0]).toContain('System');
    expect(chosen[1]).toContain('lang="en"');
});

/** The tag of the control with this id. */
const control = (html: string, id: string) =>
    new RegExp(`<(?:input|button)[^>]*\\sid="${id}"[^>]*>`).exec(html)?.[0];

it.each<[string, () => string, string[]]>([
    [
        'profile',
        () => {
            // The server stores no capitals, so this one counts as changed.
            page.props.auth.user.email = 'New@example.com';

            return profile();
        },
        ['name', 'email', 'current_password', 'handle', 'profile_is_public'],
    ],
    [
        'delete account',
        () => {
            dialogs.areOpen = true;

            return profile();
        },
        ['password'],
    ],
    [
        'security',
        security,
        ['current_password', 'password', 'password_confirmation'],
    ],
    [
        'the code of two-factor',
        () =>
            renderToStaticMarkup(
                createElement(CodeStep, { onDone: () => {}, onBack: () => {} }),
            ),
        ['code'],
    ],
])('puts each error of %s on its own field', (_name, draw, fields) => {
    server.errors = Object.fromEntries(
        fields.map((field) => [field, `Wrong ${field}.`]),
    );

    const html = draw();

    for (const field of fields) {
        expect(control(html, field)).toContain('aria-invalid="true"');
        expect(control(html, field)).toContain(`${field}-error`);
        expect(html).toMatch(
            new RegExp(`id="${field}-error"[^>]*>.*?Wrong ${field}\\.<`),
        );
    }
});

it('says beside the avatars that the choice was refused', () => {
    server.errors = { avatar: 'Choose an avatar.' };

    expect(profile()).toMatch(/id="avatar-error"[^>]*>.*?Choose an avatar\.</);
});

it('asks for the current password only when the email changes', () => {
    expect(control(profile(), 'current_password')).toBeUndefined();
});

it('draws a handle that cannot change as disabled, with the date under the field', () => {
    const html = profile('24 January 2027');

    expect(control(html, 'handle')).toContain('disabled=""');
    expect(html).toMatch(/id="handle-help"[^>]*>[^<]*24 January 2027/);
    expect(html).toMatch(
        /<button[^>]*aria-disabled="true"[^>]*data-test="update-handle-button"/,
    );
});

it.each([
    ['profile', () => profile(), 4],
    ['security', security, 1],
])('says "Saved." beside each save button of %s', (_name, draw, count) => {
    expect(draw()).not.toContain('Saved.');

    server.hasSaved = true;

    expect(
        draw().match(/<\/button><p role="status"[^>]*>.*?Saved\.<\/span>/g),
    ).toHaveLength(count);
});

/** The form on the page that is sent to this address. */
const formTo = (address: string) =>
    forms.find(({ action }) => action === address)!;

it('makes the pages in the history unreadable when the account is deleted', () => {
    dialogs.areOpen = true;
    profile();

    const { onStart } = formTo(ProfileController.destroy.form().action);
    expect(clearHistory).not.toHaveBeenCalled();

    onStart?.({});
    expect(clearHistory).toHaveBeenCalledOnce();
});

it.each([true, false])(
    'sends whether the profile is public, and shares only a public one: %s',
    (isPublic) => {
        vi.stubGlobal('window', { location: { origin: 'https://game.test' } });
        page.props.auth.user.profile_is_public = isPublic;

        const sheet = /<section id="public-profile".*?<\/section>/s.exec(
            profile(),
        )![0];
        const { transform } = formTo(
            ProfileVisibilityController.update.form().action,
        );

        expect(transform?.({})).toEqual({ profile_is_public: isPublic });
        expect(/<button[^>]*>.*?Copy link/s.test(sheet)).toBe(isPublic);
        expect(sheet.includes('https://game.test/')).toBe(isPublic);
    },
);

it('finds a wrong setup code in the error bag that Fortify uses', () => {
    expect(
        renderToStaticMarkup(
            createElement(CodeStep, { onDone: () => {}, onBack: () => {} }),
        ),
    ).toContain('data-bag="confirmTwoFactorAuthentication"');
});

const setup = (
    props: Partial<ComponentProps<typeof TwoFactorSetupModal>> = {},
) =>
    renderToStaticMarkup(
        createElement(TwoFactorSetupModal, {
            isOpen: true,
            onClose: () => {},
            onClosed: () => {},
            requiresConfirmation: true,
            twoFactorEnabled: false,
            qrCodeSvg: '<svg id="qr"></svg>',
            manualSetupKey: 'SETUPKEY',
            fetchSetupData: async () => {},
            errors: [],
            ...props,
        }),
    );

it('names the setup key and the button that copies it', () => {
    expect(setup()).toMatch(/<label for="setup-key"[^>]*>Setup key</);
    expect(control(setup(), 'setup-key')).toContain('value="SETUPKEY"');
    expect(setup()).toMatch(/<button[^>]*aria-label="Copy the setup key"/);
});

it('draws the QR code dark on white, without a filter', () => {
    const box = /<div[^>]*role="img"[^>]*><svg id="qr">/.exec(setup())?.[0];

    expect(box).toContain('bg-white');
    expect(box).toContain('aria-label="QR code');
    expect(box).not.toMatch(/filter|invert/);
});

it('offers another try when the QR code or the key cannot be loaded', () => {
    const html = setup({ errors: ['Failed to fetch QR code'] });

    expect(html).toMatch(/role="alert".*Failed to fetch QR code/);
    expect(html).toContain('Try again');
    expect(setup()).not.toContain('Try again');
});

it('keeps hidden recovery codes out of the page', () => {
    const html = renderToStaticMarkup(
        createElement(TwoFactorRecoveryCodes, {
            recoveryCodesList: ['secret-code'],
            fetchRecoveryCodes: async () => {},
            errors: [],
        }),
    );

    expect(html).toContain('View recovery codes');
    expect(html).toContain('aria-expanded="false"');
    expect(html).not.toContain('secret-code');
});

it('names the passkey on its remove button', () => {
    expect(
        renderToStaticMarkup(
            createElement(PasskeyItem, {
                passkey: {
                    id: 1,
                    name: 'MacBook',
                    authenticator: null,
                    created_at_diff: '1 day ago',
                    last_used_at_diff: null,
                },
            }),
        ),
    ).toMatch(/<button[^>]*aria-label="Remove MacBook"/);
});

/** A document that says which element was given the focus. */
function watchFocus(): string[] {
    const taken: string[] = [];

    vi.stubGlobal('document', {
        getElementById: (id: string) => ({ focus: () => taken.push(id) }),
    });

    return taken;
}

// Value: protects=a press beside the sheet does not throw away the typed password; fails_when=closesOnOutsidePress
// is removed from the delete-account sheet; why_new=sheet-dialog.test.ts covers the prop, not who sets it;
// seam=none; no_claim=Radix itself (its handler is called here, not pressed)
it('keeps the delete-account sheet open on a press outside', () => {
    dialogs.areOpen = true;
    profile();

    const event = new Event('interact', { cancelable: true });
    sheets.at(-1)!.onInteractOutside!(event);

    expect(event.defaultPrevented).toBe(true);
});

// Value: protects=the focus lands on the topic when a save removes or disables what had it; fails_when=an onSuccess
// is dropped or names another topic; why_new=no test calls these; seam=none; no_claim=real focus (document stubbed)
it('gives the topic the focus after a save that takes away the focused control', () => {
    const taken = watchFocus();

    profile();
    formTo(ProfileController.update.form().action).onSuccess!();
    expect(taken).toEqual([]);

    forms.length = 0;
    page.props.auth.user.email = 'New@example.com';
    profile();
    formTo(ProfileController.update.form().action).onSuccess!();
    formTo(HandleController.update.form().action).onSuccess!();

    render(editSecurity.url(), Security, {
        passwordRules: '',
        canManageTwoFactor: true,
        twoFactorEnabled: true,
    });
    formTo(disable.form().action).onSuccess!();

    expect(taken).toEqual([
        'profile-heading',
        'handle-heading',
        'two-factor-heading',
    ]);
});

// Value: protects=after a passkey is removed the focus does not fall to the page; fails_when=onCloseAutoFocus or its
// focusTopic is removed; why_new=only the button's name is tested; seam=none; no_claim=the row that stays (no ref)
it('gives the passkeys topic the focus when the row of the removed passkey is gone', () => {
    const taken = watchFocus();
    dialogs.areOpen = true;
    renderToStaticMarkup(
        createElement(PasskeyItem, {
            passkey: {
                id: 1,
                name: 'MacBook',
                authenticator: null,
                created_at_diff: '1 day ago',
                last_used_at_diff: null,
            },
        }),
    );

    const event = new Event('closeautofocus', { cancelable: true });
    sheets.at(-1)!.onCloseAutoFocus!(event);

    expect(event.defaultPrevented).toBe(true);
    expect(taken).toEqual(['passkeys-heading']);
});

// Value: protects=only an unverified address is offered a new link, from a form of its own; fails_when=the condition
// is inverted, the status is ignored or the form moves inside the profile form; why_new=every render here was
// verified; seam=none; no_claim=that the mail is sent (form mocked)
it('offers a new verification link only for an unverified address', () => {
    const sent = 'A new verification link has been sent';
    const draw = (status?: string) =>
        render(editProfile.url(), Profile, {
            mustVerifyEmail: true,
            status,
            handleChangeableOn: null,
            avatars: [],
        });

    expect(draw()).not.toContain('Resend verification email');

    page.props.auth.user.email_verified_at = null;
    const html = draw();

    expect(html).toContain('Resend verification email');
    expect(html).not.toContain(sent);
    expect(html).not.toMatch(/<form(?:(?!<\/form>).)*<form/s);
    expect(formTo(send.form().action)).toBeDefined();
    expect(draw('verification-link-sent')).toContain(sent);
});
