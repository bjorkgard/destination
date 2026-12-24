import { Head } from '@inertiajs/react';
import { AuthForm, FormFailure } from '@/components/auth/auth-form';
import { FormStatus } from '@/components/auth/form-status';
import PasskeyVerify from '@/components/passkey-verify';
import PasswordInput from '@/components/password-input';
import { SheetField } from '@/components/table/sheet-field';
import { TactileButton } from '@/components/table/tactile-button';
import TextLink from '@/components/text-link';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { t } from '@/lib/i18n';
import { register } from '@/routes';
import { store } from '@/routes/login';
import { request } from '@/routes/password';

type Props = {
    status?: string;
    canResetPassword: boolean;
};

export default function Login({ status, canResetPassword }: Props) {
    return (
        <>
            <Head title={t('Log in')} />

            <FormStatus>{status}</FormStatus>

            <PasskeyVerify />

            <AuthForm
                {...store.form()}
                resetOnSuccess={['password']}
                className="flex flex-col gap-6"
            >
                {({ processing, errors, failure }) => (
                    <>
                        <SheetField
                            id="email"
                            label={t('Email address')}
                            error={errors.email}
                        >
                            {(control) => (
                                <Input
                                    {...control}
                                    type="email"
                                    name="email"
                                    required
                                    autoFocus
                                    autoComplete="email"
                                    placeholder="email@example.com"
                                />
                            )}
                        </SheetField>

                        <div>
                            <SheetField
                                id="password"
                                label={t('Password')}
                                error={errors.password}
                            >
                                {(control) => (
                                    <PasswordInput
                                        {...control}
                                        name="password"
                                        required
                                        autoComplete="current-password"
                                    />
                                )}
                            </SheetField>
                            {canResetPassword && (
                                <TextLink
                                    href={request()}
                                    className="mt-1 inline-flex min-h-11 items-center text-body"
                                >
                                    {t('Forgot your password?')}
                                </TextLink>
                            )}
                            <label className="flex min-h-11 items-center gap-3 text-body">
                                <Checkbox name="remember" />
                                {t('Remember me')}
                            </label>
                        </div>

                        <FormFailure kind={failure} />

                        <TactileButton
                            type="submit"
                            isBusy={processing}
                            data-test="login-button"
                        >
                            {t('Log in')}
                        </TactileButton>

                        <p className="text-body text-ink-soft">
                            {t("Don't have an account?")}{' '}
                            <TextLink
                                href={register()}
                                className="inline-flex min-h-11 items-center"
                            >
                                {t('Sign up')}
                            </TextLink>
                        </p>
                    </>
                )}
            </AuthForm>
        </>
    );
}

Login.layout = () => ({
    title: t('Log in to your account'),
    description: t('Enter your email and password below to log in'),
});
