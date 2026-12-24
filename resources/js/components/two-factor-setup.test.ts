import { Fragment, createElement, isValidElement } from 'react';
import type { ComponentProps, ReactElement, ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, expect, it, vi } from 'vite-plus/test';
import { AuthForm } from '@/components/auth/auth-form';
import { SheetDialogContent } from '@/components/table/sheet-dialog';
import { TactileButton } from '@/components/table/tactile-button';
import TwoFactorChallenge from '@/pages/auth/two-factor-challenge';
import ManageTwoFactor from './manage-two-factor';
import { TwoFactorCodeField } from './two-factor-code-field';
import { TwoFactorLoadError } from './two-factor-load-error';
import TwoFactorRecoveryCodes from './two-factor-recovery-codes';
import TwoFactorSetupModal, { CodeStep } from './two-factor-setup-modal';

const { react, submit } = vi.hoisted(() => {
    type Slot = { value?: unknown; deps?: unknown[] };

    return {
        /** What the component keeps between renders, in the order it asks. */
        react: {
            slots: [] as Slot[],
            next: 0,
            isStale: false,
            isKept: false,
            effects: [] as (() => void)[],
        },
        /** Answers for the QR code and the setup key. */
        submit: async ({ url }: { url: string }) =>
            url.includes('qr')
                ? { svg: '<svg id="qr"></svg>' }
                : { secretKey: 'SETUPKEY' },
    };
});

// Without a browser: draw() below runs one component again and again, and keeps its state by the order of the calls.
// What html() draws uses React itself.
vi.mock('react', async (importOriginal) => {
    const actual = await importOriginal<typeof import('react')>();
    const slotFor = (initial: unknown) =>
        (react.slots[react.next++] ??= {
            value: typeof initial === 'function' ? initial() : initial,
        });
    const hasChanged = (slot: { deps?: unknown[] }, deps: unknown[]) =>
        !slot.deps?.every((dep, index) => dep === deps[index]);
    const fakes = {
        useState: (initial: unknown) => {
            const slot = slotFor(initial);

            return [
                slot.value,
                (next: unknown) => {
                    const value =
                        typeof next === 'function' ? next(slot.value) : next;
                    react.isStale ||= value !== slot.value;
                    slot.value = value;
                },
            ];
        },
        useRef: (initial: unknown) => slotFor({ current: initial }).value,
        useMemo: (create: () => unknown) => create(),
        useCallback: (callback: unknown, deps: unknown[]) => {
            const slot = slotFor(undefined);

            if (hasChanged(slot, deps)) {
                Object.assign(slot, { value: callback, deps });
            }

            return slot.value;
        },
        useEffectEvent: (callback: unknown) => callback,
        useEffect: (effect: () => void, deps: unknown[]) => {
            const slot = slotFor(undefined);

            if (hasChanged(slot, deps)) {
                slot.deps = deps;
                react.effects.push(effect);
            }
        },
    };

    return {
        ...actual,
        ...Object.fromEntries(
            Object.entries(fakes).map(([name, fake]) => [
                name,
                (...args: unknown[]) =>
                    (
                        (react.isKept
                            ? fake
                            : actual[name as keyof typeof fakes]) as (
                            ...args: unknown[]
                        ) => unknown
                    )(...args),
            ]),
        ),
    };
});

vi.mock('@inertiajs/react', async () => {
    const { createElement: element } = await import('react');

    return {
        Form: ({ children }: { children: (form: object) => ReactNode }) =>
            element('form', null, children({ errors: {}, processing: false })),
        Head: () => null,
        Link: () => null,
        router: {},
        setLayoutProps: () => {},
        useHttp: () => ({ submit }),
        usePage: () => ({ props: { locale: 'en' } }),
    };
});

beforeEach(() => {
    react.slots.length = 0;
});

/** Runs the component until nothing changes, and answers what it drew. */
function draw<Props>(
    component: (props: Props) => ReactNode,
    props: Props,
): ReactNode {
    let drawn: ReactNode;

    react.isKept = true;

    do {
        react.isStale = false;
        react.next = 0;
        drawn = component(props);
        react.effects.splice(0).forEach((effect) => effect());
    } while (react.isStale);

    react.isKept = false;

    return drawn;
}

const html = (drawn: ReactNode) =>
    renderToStaticMarkup(createElement(Fragment, null, drawn));

/** The props of the first element of this type, also inside a form. */
function propsOf<Props>(
    drawn: ReactNode,
    type: (props: Props) => ReactNode,
): Props {
    const search = (node: ReactNode): Props | undefined => {
        if (Array.isArray(node)) {
            for (const each of node) {
                const found = search(each);

                if (found) {
                    return found;
                }
            }
        }

        if (!isValidElement(node)) {
            return undefined;
        }

        const { props } = node as ReactElement<{ children?: unknown }>;

        if (node.type === type) {
            return props as Props;
        }

        return search(
            (typeof props.children === 'function'
                ? props.children({ errors: {}, processing: false })
                : props.children) as ReactNode,
        );
    };

    return search(drawn)!;
}

/** The button with this text. */
const button = (markup: string, text: string) =>
    markup
        .match(/<button.*?<\/button>/gs)
        ?.find((each) => each.replace(/<[^>]*>/g, '') === text);

const manage = (server: Partial<ComponentProps<typeof ManageTwoFactor>> = {}) =>
    draw(ManageTwoFactor, {
        canManageTwoFactor: true,
        requiresConfirmation: true,
        twoFactorEnabled: false,
        hasUnfinishedTwoFactorSetup: false,
        ...server,
    });
const unfinished = { hasUnfinishedTwoFactorSetup: true };
const setup = (drawn: ReactNode) => propsOf(drawn, TwoFactorSetupModal);

/** Presses "Enable 2FA", and loads the QR code and the key into the pop-up. */
async function startSetup() {
    propsOf(manage(), AuthForm).onSuccess?.({} as never);
    await setup(manage(unfinished)).fetchSetupData();

    expect(setup(manage(unfinished))).toMatchObject({
        isOpen: true,
        qrCodeSvg: '<svg id="qr"></svg>',
        manualSetupKey: 'SETUPKEY',
    });
}

it('goes back to "Enable 2FA" without the old key when the server has cancelled the setup', async () => {
    await startSetup();
    setup(manage(unfinished)).onClose();
    expect(html(manage(unfinished))).toContain('Continue setup');

    const cancelled = manage();

    expect(html(cancelled)).toContain('Enable 2FA');
    expect(html(cancelled)).not.toContain('Continue setup');
    expect(setup(cancelled)).toMatchObject({
        qrCodeSvg: null,
        manualSetupKey: null,
    });
});

it('closes an open pop-up when the server has cancelled the setup', async () => {
    await startSetup();

    expect(setup(manage()).isOpen).toBe(false);
});

it('keeps the pop-up and its key after a wrong code, and when two-factor has just been turned on', async () => {
    await startSetup();

    for (const server of [unfinished, { twoFactorEnabled: true }]) {
        expect(setup(manage(server))).toMatchObject({
            isOpen: true,
            manualSetupKey: 'SETUPKEY',
        });
    }
});

// Pressing "Enable 2FA" then would make Fortify cancel it.
it('continues a setup that this page has not loaded the key of', () => {
    expect(html(manage(unfinished))).toContain('Continue setup');
});

it('opens no pop-up when the server has no setup after "Enable 2FA"', () => {
    propsOf(manage(), AuthForm).onSuccess?.({} as never);

    expect(setup(manage()).isOpen).toBe(false);
});

const codeStep = () => draw(CodeStep, { onDone: () => {}, onBack: () => {} });
const challenge = () => draw(TwoFactorChallenge, undefined as never);
const type = (drawn: ReactNode, code: string) =>
    propsOf(drawn, TwoFactorCodeField).onChange(code);
const typed = (drawn: ReactNode) =>
    /<input[^>]*name="code"[^>]*>/
        .exec(html(drawn))![0]
        .match(/ value="(.*?)"/)![1];

it('confirms the setup only with six digits', () => {
    for (const [code, isDisabled] of [
        ['', true],
        ['12345', true],
        ['123456', false],
    ] as const) {
        type(codeStep(), code);

        // Enter presses this button too, and it then sends nothing. See tactile-button.test.ts.
        expect(
            button(html(codeStep()), 'Confirm')!.includes(
                'aria-disabled="true"',
            ),
        ).toBe(isDisabled);
    }
});

it.each([
    ['setup', codeStep],
    ['log in', challenge],
])('empties the slots of the %s when the form is reset', (_name, step) => {
    type(step(), '123456');
    expect(typed(step())).toBe('123456');

    // Inertia does this after a refusal, and not after a 429 or a lost connection.
    expect(propsOf(step(), AuthForm).resetOnError).toBe(true);
    propsOf(step(), AuthForm).onReset?.({} as never);
    expect(typed(step())).toBe('');
});

it('starts with empty slots after a look at the recovery codes', () => {
    const switchKind = () => {
        const { children } = propsOf(challenge(), AuthForm);
        const link = (children({ errors: {} } as never) as ReactElement<any>)
            .props.children;

        link.at(-1).props.children.at(-1).props.onClick();
    };

    type(challenge(), '123');
    switchKind();
    switchKind();

    expect(typed(challenge())).toBe('');
});

it('puts the focus on the button that replaces the pressed one in the pop-up, and leaves it to the pop-up when it opens', () => {
    const popUp = (errors: string[] = []) =>
        propsOf(
            draw(TwoFactorSetupModal, {
                isOpen: true,
                onClose: () => {},
                onClosed: () => {},
                requiresConfirmation: true,
                twoFactorEnabled: false,
                qrCodeSvg: '<svg></svg>',
                manualSetupKey: 'SETUPKEY',
                fetchSetupData: async () => {},
                errors,
            }),
            SheetDialogContent,
        );
    const takesFocus = (name: string, errors?: string[]) =>
        button(html(popUp(errors).children), name)!.includes('autofocus');
    const failed = ['Failed to fetch QR code'];

    expect(takesFocus('Continue')).toBe(false);

    // The button that was there while it loaded is gone.
    expect(takesFocus('Try again', failed)).toBe(true);
    propsOf(popUp(failed).children, TwoFactorLoadError).onRetry();
    expect(takesFocus('Continue')).toBe(true);

    popUp().onCloseAutoFocus?.({ preventDefault: () => {} } as never);
    expect(takesFocus('Continue')).toBe(false);

    (popUp().children as ReactElement<any>).props.onNextStep();
    propsOf(popUp().children, CodeStep).onBack();
    expect(takesFocus('Continue')).toBe(true);
});

// Value: protects=the codes are fetched when asked for, shown, fetched again after new ones, and a failure offers
// another try; fails_when=one of these fetches is dropped or the list is not drawn; why_new=only the hidden state is
// tested; seam=none; no_claim=the server's codes (fetch is a mock)
it('fetches the recovery codes to show them, again after new ones, and on another try', () => {
    const fetchRecoveryCodes = vi.fn(async () => {});
    const codes = (recoveryCodesList: string[], errors: string[] = []) =>
        draw(TwoFactorRecoveryCodes, {
            recoveryCodesList,
            fetchRecoveryCodes,
            errors,
        });

    propsOf(codes([]), TactileButton).onClick!({} as never);
    expect(fetchRecoveryCodes).toHaveBeenCalledTimes(1);
    expect(html(codes([]))).toContain('Loading recovery codes');

    const shown = codes(['code-one']);
    expect(html(shown)).toContain('<li>code-one</li>');
    propsOf(shown, AuthForm).onSuccess!({} as never);
    expect(fetchRecoveryCodes).toHaveBeenCalledTimes(2);

    const message = 'Failed to fetch recovery codes';
    // Two fetches at once can both fail.
    const failed = codes([], [message, message]);
    expect(html(failed).split(message)).toHaveLength(2);
    propsOf(failed, TwoFactorLoadError).onRetry();
    expect(fetchRecoveryCodes).toHaveBeenCalledTimes(3);
});
