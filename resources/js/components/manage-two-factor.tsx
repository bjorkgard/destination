import { ShieldCheck } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { AuthForm, FormFailure } from '@/components/auth/auth-form';
import { SettingsTopic, focusTopic } from '@/components/settings-topic';
import { TactileButton } from '@/components/table/tactile-button';
import TwoFactorRecoveryCodes from '@/components/two-factor-recovery-codes';
import TwoFactorSetupModal from '@/components/two-factor-setup-modal';
import { useTwoFactorAuth } from '@/hooks/use-two-factor-auth';
import { disable, enable } from '@/routes/two-factor';
import { t } from '@/lib/i18n';

export type Props = {
    canManageTwoFactor?: boolean;
    requiresConfirmation?: boolean;
    twoFactorEnabled?: boolean;
    /** Fortify cancels a setup without a code at the next load of the page, so only the server knows. */
    hasUnfinishedTwoFactorSetup?: boolean;
};

const TOPIC = 'two-factor';

export default function ManageTwoFactor(props: Props) {
    const requiresConfirmation = props.requiresConfirmation ?? false;
    const twoFactorEnabled = props.twoFactorEnabled ?? false;
    const hasUnfinishedSetup = props.hasUnfinishedTwoFactorSetup ?? false;
    const hasSecret = twoFactorEnabled || hasUnfinishedSetup;

    const {
        qrCodeSvg,
        manualSetupKey,
        clearSetupData,
        clearTwoFactorAuthData,
        fetchSetupData,
        recoveryCodesList,
        fetchRecoveryCodes,
        errors,
    } = useTwoFactorAuth();
    const [showSetupModal, setShowSetupModal] = useState<boolean>(false);
    const setupButton = useRef<HTMLButtonElement>(null);

    useEffect(() => {
        if (!hasSecret) {
            clearTwoFactorAuthData();
        }
    }, [hasSecret, clearTwoFactorAuthData]);

    if (!(props.canManageTwoFactor ?? false)) {
        return null;
    }

    const handleSetupClosed = () => {
        if (twoFactorEnabled) {
            clearSetupData();
            focusTopic(TOPIC);
        } else {
            setupButton.current?.focus();
        }
    };

    return (
        <SettingsTopic
            name={TOPIC}
            title={t('Two-factor authentication')}
            description={t('Manage your two-factor authentication settings')}
        >
            {twoFactorEnabled ? (
                <>
                    <p className="text-body">
                        {t(
                            'You will be prompted for a secure, random pin during login, which you can retrieve from the TOTP-supported application on your phone.',
                        )}
                    </p>

                    <AuthForm
                        key="disable"
                        {...disable.form()}
                        options={{ preserveScroll: true }}
                        onSuccess={() => focusTopic(TOPIC)}
                        className="flex flex-col items-start gap-4"
                    >
                        {({ processing, failure }) => (
                            <>
                                <FormFailure kind={failure} />
                                <TactileButton
                                    type="submit"
                                    variant="red"
                                    isBusy={processing}
                                    className="max-w-full hyphens-auto"
                                >
                                    {t('Disable 2FA')}
                                </TactileButton>
                            </>
                        )}
                    </AuthForm>

                    <TwoFactorRecoveryCodes
                        recoveryCodesList={recoveryCodesList}
                        fetchRecoveryCodes={fetchRecoveryCodes}
                        errors={errors}
                    />
                </>
            ) : (
                <>
                    <p className="text-body">
                        {t(
                            'When you enable two-factor authentication, you will be prompted for a secure pin during login. This pin can be retrieved from a TOTP-supported application on your phone.',
                        )}
                    </p>

                    {hasUnfinishedSetup ? (
                        <TactileButton
                            ref={setupButton}
                            className="max-w-full self-start hyphens-auto"
                            onClick={() => setShowSetupModal(true)}
                        >
                            <ShieldCheck
                                className="size-5 shrink-0"
                                aria-hidden
                            />
                            {t('Continue setup')}
                        </TactileButton>
                    ) : (
                        <AuthForm
                            key="enable"
                            {...enable.form()}
                            options={{ preserveScroll: true }}
                            onSuccess={() => setShowSetupModal(true)}
                            className="flex flex-col items-start gap-4"
                        >
                            {({ processing, failure }) => (
                                <>
                                    <FormFailure kind={failure} />
                                    <TactileButton
                                        ref={setupButton}
                                        type="submit"
                                        isBusy={processing}
                                        className="max-w-full hyphens-auto"
                                    >
                                        {t('Enable 2FA')}
                                    </TactileButton>
                                </>
                            )}
                        </AuthForm>
                    )}
                </>
            )}

            <TwoFactorSetupModal
                isOpen={showSetupModal && hasSecret}
                onClose={() => setShowSetupModal(false)}
                onClosed={handleSetupClosed}
                requiresConfirmation={requiresConfirmation}
                twoFactorEnabled={twoFactorEnabled}
                qrCodeSvg={qrCodeSvg}
                manualSetupKey={manualSetupKey}
                fetchSetupData={fetchSetupData}
                errors={errors}
            />
        </SettingsTopic>
    );
}
