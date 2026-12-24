import { Head } from '@inertiajs/react';
import {
    index as confirmOptions,
    store as confirmStore,
} from '@/actions/Laravel/Passkeys/Http/Controllers/PasskeyConfirmationController';
import { AuthForm, FormFailure } from '@/components/auth/auth-form';
import PasskeyVerify from '@/components/passkey-verify';
import PasswordInput from '@/components/password-input';
import { SheetField } from '@/components/table/sheet-field';
import { TactileButton } from '@/components/table/tactile-button';
import { t } from '@/lib/i18n';
import { store } from '@/routes/password/confirm';

export default function ConfirmPassword() {
    return (
        <>
            <Head title={t('Confirm password')} />

            <PasskeyVerify
                routes={{
                    options: confirmOptions(),
                    submit: confirmStore(),
                }}
                label={t('Confirm with passkey')}
                separator={t('Or confirm with password')}
            />

            <AuthForm
                {...store.form()}
                resetOnSuccess={['password']}
                className="flex flex-col gap-6"
            >
                {({ processing, errors, failure }) => (
                    <>
                        <SheetField
                            id="password"
                            label={t('Password')}
                            error={errors.password}
                        >
                            {(control) => (
                                <PasswordInput
                                    {...control}
                                    name="password"
                                    autoComplete="current-password"
                                    autoFocus
                                />
                            )}
                        </SheetField>

                        <FormFailure kind={failure} />

                        <TactileButton
                            type="submit"
                            isBusy={processing}
                            data-test="confirm-password-button"
                        >
                            {t('Confirm password')}
                        </TactileButton>
                    </>
                )}
            </AuthForm>
        </>
    );
}

ConfirmPassword.layout = () => ({
    title: t('Confirm password'),
    description: t(
        'This is a secure area of the application. Please confirm your password before continuing.',
    ),
});
