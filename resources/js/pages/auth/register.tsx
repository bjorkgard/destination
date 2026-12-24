import { Head } from '@inertiajs/react';
import { useState } from 'react';
import { AuthForm, FormFailure } from '@/components/auth/auth-form';
import { AvatarPicker, HandleField } from '@/components/handle-fields';
import PasswordInput from '@/components/password-input';
import { SheetField } from '@/components/table/sheet-field';
import { TactileButton } from '@/components/table/tactile-button';
import TextLink from '@/components/text-link';
import { Input } from '@/components/ui/input';
import { t } from '@/lib/i18n';
import { login } from '@/routes';
import { privacy, terms } from '@/routes/legal';
import { store } from '@/routes/register';
import type { AvatarOption } from '@/types/player';

type Props = {
    passwordRules: string;
    avatars: AvatarOption[];
};

/** Padding on inline text gives a finger 44 px and leaves the lines and the spaces as they are. */
const inlineLink = '-mx-1 px-1 py-3.5';

export default function Register({ passwordRules, avatars }: Props) {
    const [handle, setHandle] = useState('');

    return (
        <>
            <Head title={t('Register')} />

            <AuthForm
                {...store.form()}
                resetOnSuccess={['password', 'password_confirmation']}
                className="flex flex-col gap-6"
            >
                {({ processing, errors, failure }) => (
                    <>
                        <SheetField
                            id="name"
                            label={t('Name')}
                            error={errors.name}
                        >
                            {(control) => (
                                <Input
                                    {...control}
                                    type="text"
                                    required
                                    autoFocus
                                    autoComplete="name"
                                    name="name"
                                    placeholder={t('Full name')}
                                />
                            )}
                        </SheetField>

                        <SheetField
                            id="email"
                            label={t('Email address')}
                            error={errors.email}
                        >
                            {(control) => (
                                <Input
                                    {...control}
                                    type="email"
                                    required
                                    autoComplete="email"
                                    name="email"
                                    placeholder="email@example.com"
                                />
                            )}
                        </SheetField>

                        <HandleField
                            required
                            value={handle}
                            onChange={(event) => setHandle(event.target.value)}
                            error={errors.handle}
                        />

                        <AvatarPicker
                            avatars={avatars}
                            handle={handle}
                            error={errors.avatar}
                        />

                        <SheetField
                            id="password"
                            label={t('Password')}
                            error={errors.password}
                        >
                            {(control) => (
                                <PasswordInput
                                    {...control}
                                    required
                                    autoComplete="new-password"
                                    name="password"
                                    passwordrules={passwordRules}
                                />
                            )}
                        </SheetField>

                        <SheetField
                            id="password_confirmation"
                            label={t('Confirm password')}
                            error={errors.password_confirmation}
                        >
                            {(control) => (
                                <PasswordInput
                                    {...control}
                                    required
                                    autoComplete="new-password"
                                    name="password_confirmation"
                                    passwordrules={passwordRules}
                                />
                            )}
                        </SheetField>

                        <FormFailure kind={failure} />

                        <TactileButton
                            type="submit"
                            isBusy={processing}
                            data-test="register-user-button"
                        >
                            {t('Create account')}
                        </TactileButton>

                        <p className="text-small text-ink-soft">
                            {t(
                                'By creating an account, you accept the terms and the privacy notice.',
                            )}{' '}
                            <TextLink href={terms()} className={inlineLink}>
                                {t('Terms')}
                            </TextLink>
                            {' · '}
                            <TextLink href={privacy()} className={inlineLink}>
                                {t('Privacy notice')}
                            </TextLink>
                        </p>

                        <p className="text-body text-ink-soft">
                            {t('Already have an account?')}{' '}
                            <TextLink href={login()} className={inlineLink}>
                                {t('Log in')}
                            </TextLink>
                        </p>
                    </>
                )}
            </AuthForm>
        </>
    );
}

Register.layout = () => ({
    title: t('Create an account'),
    description: t('Enter your details below to create your account'),
});
