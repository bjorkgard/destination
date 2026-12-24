import { Head, setLayoutProps } from '@inertiajs/react';
import { REGEXP_ONLY_DIGITS } from 'input-otp';
import { useMemo, useState } from 'react';
import { AuthForm, FormFailure } from '@/components/auth/auth-form';
import { SheetField } from '@/components/table/sheet-field';
import { TactileButton } from '@/components/table/tactile-button';
import { Input } from '@/components/ui/input';
import {
    InputOTP,
    InputOTPGroup,
    InputOTPSlot,
} from '@/components/ui/input-otp';
import { OTP_MAX_LENGTH } from '@/hooks/use-two-factor-auth';
import { t } from '@/lib/i18n';
import { cn } from '@/lib/utils';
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
                            <SheetField
                                id="code"
                                label={t('6-digit code')}
                                error={errors.code}
                            >
                                {/* The look goes on the slots, since the input lies unseen over them. */}
                                {({
                                    id,
                                    'aria-describedby': describedBy,
                                    'aria-invalid': isInvalid,
                                }) => (
                                    <InputOTP
                                        id={id}
                                        aria-describedby={describedBy}
                                        aria-invalid={isInvalid}
                                        name="code"
                                        maxLength={OTP_MAX_LENGTH}
                                        value={code}
                                        onChange={(value) => setCode(value)}
                                        pattern={REGEXP_ONLY_DIGITS}
                                        autoFocus
                                        containerClassName="w-full"
                                    >
                                        <InputOTPGroup className="w-full">
                                            {Array.from(
                                                { length: OTP_MAX_LENGTH },
                                                (_slot, index) => (
                                                    <InputOTPSlot
                                                        key={index}
                                                        index={index}
                                                        className={cn(
                                                            'h-12 w-auto min-w-0 flex-1 border-line text-body shadow-none first:rounded-l-field last:rounded-r-field',
                                                            errors.code &&
                                                                'border-y-2 border-r-2 border-danger-text first:border-l-2',
                                                        )}
                                                    />
                                                ),
                                            )}
                                        </InputOTPGroup>
                                    </InputOTP>
                                )}
                            </SheetField>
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
