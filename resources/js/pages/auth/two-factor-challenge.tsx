import { Head, setLayoutProps } from '@inertiajs/react';
import { useMemo, useState } from 'react';
import { AuthForm, FormFailure } from '@/components/auth/auth-form';
import { SheetField } from '@/components/table/sheet-field';
import { TactileButton } from '@/components/table/tactile-button';
import { TwoFactorCodeField } from '@/components/two-factor-code-field';
import { Input } from '@/components/ui/input';
import { t } from '@/lib/i18n';
import { store } from '@/routes/two-factor/login';

export default function TwoFactorChallenge() {
    const [showRecoveryInput, setShowRecoveryInput] = useState<boolean>(false);
    const [code, setCode] = useState<string>('');

    const authConfigContent = useMemo<{
        title: string;
        description: string;
        toggleText: string;
    }>(() => {
        if (showRecoveryInput) {
            return {
                title: t('Recovery code'),
                description: t(
                    'Please confirm access to your account by entering one of your emergency recovery codes.',
                ),
                toggleText: t('login using an authentication code'),
            };
        }

        return {
            title: t('Authentication code'),
            description: t(
                'Enter the authentication code provided by your authenticator application.',
            ),
            toggleText: t('login using a recovery code'),
        };
    }, [showRecoveryInput]);

    setLayoutProps({
        title: authConfigContent.title,
        description: authConfigContent.description,
    });

    const toggleRecoveryMode = (): void => {
        setShowRecoveryInput(!showRecoveryInput);
        setCode('');
    };

    const codeKind = showRecoveryInput ? 'recovery' : 'code';

    return (
        <>
            <Head title={t('Two-factor authentication')} />

            {/* Another kind of code is another form, so what went wrong with the first does not follow. */}
            <AuthForm
                key={codeKind}
                {...store.form()}
                className="flex flex-col gap-6"
                resetOnError
                resetOnSuccess={!showRecoveryInput}
                onReset={() => setCode('')}
            >
                {({ errors, processing, failure }) => (
                    <>
                        {showRecoveryInput ? (
                            <SheetField
                                id="recovery_code"
                                label={t('One of your recovery codes')}
                                error={errors.recovery_code}
                            >
                                {(control) => (
                                    <Input
                                        {...control}
                                        name="recovery_code"
                                        type="text"
                                        autoFocus
                                        required
                                    />
                                )}
                            </SheetField>
                        ) : (
                            <TwoFactorCodeField
                                code={code}
                                onChange={setCode}
                                error={errors.code}
                            />
                        )}

                        <FormFailure kind={failure} />

                        <TactileButton type="submit" isBusy={processing}>
                            {t('Continue')}
                        </TactileButton>

                        <p className="text-body text-ink-soft">
                            {t('or you can')}{' '}
                            <button
                                type="button"
                                className="max-w-full cursor-pointer rounded-sm py-2.5 text-start hyphens-auto text-ink underline decoration-line underline-offset-4 hover:decoration-current focus-visible:focus-table"
                                onClick={toggleRecoveryMode}
                            >
                                {authConfigContent.toggleText}
                            </button>
                        </p>
                    </>
                )}
            </AuthForm>
        </>
    );
}
