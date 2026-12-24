import { Head } from '@inertiajs/react';
import { AuthForm, FormFailure } from '@/components/auth/auth-form';
import { FormStatus } from '@/components/auth/form-status';
import { SheetField } from '@/components/table/sheet-field';
import { TactileButton } from '@/components/table/tactile-button';
import TextLink from '@/components/text-link';
import { Input } from '@/components/ui/input';
import { t } from '@/lib/i18n';
import { login } from '@/routes';
import { email } from '@/routes/password';

export default function ForgotPassword({ status }: { status?: string }) {
    return (
        <>
            <Head title={t('Forgot password')} />

            <FormStatus>{status}</FormStatus>

            <AuthForm {...email.form()} className="flex flex-col gap-6">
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
                                    autoComplete="off"
                                    autoFocus
                                    placeholder="email@example.com"
                                />
                            )}
                        </SheetField>

                        <FormFailure kind={failure} />

                        <TactileButton
                            type="submit"
                            isBusy={processing}
                            data-test="email-password-reset-link-button"
                        >
                            {t('Email password reset link')}
                        </TactileButton>
                    </>
                )}
            </AuthForm>

            <p className="text-body text-ink-soft">
                {t('Or, return to')}{' '}
                <TextLink
                    href={login()}
                    className="inline-flex min-h-11 items-center"
                >
                    {t('log in')}
                </TextLink>
            </p>
        </>
    );
}

ForgotPassword.layout = () => ({
    title: t('Forgot password'),
    description: t('Enter your email to receive a password reset link'),
});
