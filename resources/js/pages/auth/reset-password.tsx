import { Head } from '@inertiajs/react';
import { AuthForm, FormFailure } from '@/components/auth/auth-form';
import PasswordInput from '@/components/password-input';
import { SheetField } from '@/components/table/sheet-field';
import { TactileButton } from '@/components/table/tactile-button';
import { Input } from '@/components/ui/input';
import { t } from '@/lib/i18n';
import { update } from '@/routes/password';

type Props = {
    token: string;
    email: string;
    passwordRules: string;
};

export default function ResetPassword({ token, email, passwordRules }: Props) {
    return (
        <>
            <Head title={t('Reset password')} />

            <AuthForm
                {...update.form()}
                transform={(data) => ({ ...data, token, email })}
                resetOnSuccess={['password', 'password_confirmation']}
                className="flex flex-col gap-6"
            >
                {({ processing, errors, failure }) => (
                    <>
                        <SheetField
                            id="email"
                            label={t('Email')}
                            error={errors.email}
                        >
                            {(control) => (
                                <Input
                                    {...control}
                                    type="email"
                                    name="email"
                                    autoComplete="email"
                                    value={email}
                                    readOnly
                                />
                            )}
                        </SheetField>

                        <SheetField
                            id="password"
                            label={t('Password')}
                            error={errors.password}
                        >
                            {(control) => (
                                <PasswordInput
                                    {...control}
                                    name="password"
                                    autoComplete="new-password"
                                    autoFocus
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
                                    name="password_confirmation"
                                    autoComplete="new-password"
                                    passwordrules={passwordRules}
                                />
                            )}
                        </SheetField>

                        <FormFailure kind={failure} />

                        <TactileButton
                            type="submit"
                            isBusy={processing}
                            data-test="reset-password-button"
                        >
                            {t('Reset password')}
                        </TactileButton>
                    </>
                )}
            </AuthForm>
        </>
    );
}

ResetPassword.layout = () => ({
    title: t('Reset password'),
    description: t('Please enter your new password below'),
});
