import { Check, Copy } from 'lucide-react';
import { useEffect, useEffectEvent, useState } from 'react';
import { AuthForm, FormFailure } from '@/components/auth/auth-form';
import {
    SheetDialog,
    SheetDialogContent,
} from '@/components/table/sheet-dialog';
import { SheetField } from '@/components/table/sheet-field';
import { TactileButton } from '@/components/table/tactile-button';
import { TwoFactorCodeField } from '@/components/two-factor-code-field';
import { TwoFactorLoadError } from '@/components/two-factor-load-error';
import { Input } from '@/components/ui/input';
import { Spinner } from '@/components/ui/spinner';
import { useClipboard } from '@/hooks/use-clipboard';
import { OTP_MAX_LENGTH } from '@/hooks/use-two-factor-auth';
import { confirm } from '@/routes/two-factor';
import { t } from '@/lib/i18n';
import { cn } from '@/lib/utils';

function SetupStep({
    qrCodeSvg,
    manualSetupKey,
    buttonText,
    onNextStep,
    autoFocus,
}: {
    qrCodeSvg: string | null;
    manualSetupKey: string | null;
    buttonText: string;
    onNextStep: () => void;
    autoFocus: boolean;
}) {
    return (
        <>
            {qrCodeSvg ? (
                // Dark on white in the evening too, since some apps cannot read an inverted code.
                <div
                    role="img"
                    aria-label={t('QR code for your authenticator app')}
                    className={cn(QR_BOX, 'bg-white [&_svg]:size-full')}
                    dangerouslySetInnerHTML={{ __html: qrCodeSvg }}
                />
            ) : (
                <div className={cn(QR_BOX, 'grid place-items-center')}>
                    <Spinner />
                </div>
            )}

            <TactileButton onClick={onNextStep} autoFocus={autoFocus}>
                {buttonText}
            </TactileButton>

            <div className="flex items-center gap-3 text-center text-small text-ink-soft before:h-px before:grow before:bg-line after:h-px after:grow after:bg-line">
                {t('or, enter the code manually')}
            </div>

            <SetupKey value={manualSetupKey} />
        </>
    );
}

const QR_BOX =
    'mx-auto aspect-square w-64 max-w-full rounded-field border border-line p-4';

function SetupKey({ value }: { value: string | null }) {
    const [copiedText, copy] = useClipboard();
    const isCopied = value !== null && copiedText === value;
    const IconComponent = isCopied ? Check : Copy;

    return (
        <SheetField id="setup-key" label={t('Setup key')}>
            {({ className, ...control }) => (
                <div className="flex gap-2">
                    <Input
                        {...control}
                        readOnly
                        value={value ?? ''}
                        className={cn(className, 'min-w-0 font-mono')}
                    />
                    <TactileButton
                        variant="white"
                        isDisabled={value === null}
                        aria-label={t('Copy the setup key')}
                        className="px-3.5"
                        onClick={() => {
                            if (value !== null) {
                                void copy(value);
                            }
                        }}
                    >
                        <IconComponent className="size-5" aria-hidden />
                    </TactileButton>
                    <span role="status" className="sr-only">
                        {isCopied && t('Copied')}
                    </span>
                </div>
            )}
        </SheetField>
    );
}

/** The code from the app proves that it was set up right. */
export function CodeStep({
    onDone,
    onBack,
}: {
    onDone: () => void;
    onBack: () => void;
}) {
    const [code, setCode] = useState<string>('');

    return (
        <AuthForm
            {...confirm.form()}
            // Fortify's name for it.
            errorBag="confirmTwoFactorAuthentication"
            options={{ preserveScroll: true }}
            onSuccess={onDone}
            resetOnError
            resetOnSuccess
            onReset={() => setCode('')}
            className="flex flex-col gap-6"
        >
            {({ processing, errors, failure }) => (
                <>
                    <TwoFactorCodeField
                        code={code}
                        onChange={setCode}
                        error={errors.code}
                    />

                    <FormFailure kind={failure} />

                    <div className="flex flex-wrap gap-3">
                        <TactileButton
                            variant="white"
                            className="flex-1"
                            onClick={onBack}
                            isDisabled={processing}
                        >
                            {t('Back')}
                        </TactileButton>
                        <TactileButton
                            type="submit"
                            className="flex-1"
                            // Fortify deletes the setup when it gets an empty code.
                            isDisabled={code.length < OTP_MAX_LENGTH}
                            isBusy={processing}
                        >
                            {t('Confirm')}
                        </TactileButton>
                    </div>
                </>
            )}
        </AuthForm>
    );
}

type Props = {
    isOpen: boolean;
    onClose: () => void;
    /** The sheet is gone, and the focus has nowhere to go back to by itself. */
    onClosed: () => void;
    requiresConfirmation: boolean;
    twoFactorEnabled: boolean;
    qrCodeSvg: string | null;
    manualSetupKey: string | null;
    fetchSetupData: () => Promise<void>;
    errors: string[];
};

export default function TwoFactorSetupModal({
    isOpen,
    onClose,
    onClosed,
    requiresConfirmation,
    twoFactorEnabled,
    qrCodeSvg,
    manualSetupKey,
    fetchSetupData,
    errors,
}: Props) {
    const [showVerificationStep, setShowVerificationStep] =
        useState<boolean>(false);
    /** The pressed button went away, so what comes instead takes the focus. When it opens, the sheet gives the focus. */
    const [hasGoneBack, setHasGoneBack] = useState<boolean>(false);
    const needsSetupData = isOpen && !qrCodeSvg;
    const fetchMissing = useEffectEvent(() => void fetchSetupData());

    useEffect(() => {
        if (needsSetupData) {
            fetchMissing();
        }
    }, [needsSetupData]);

    const [title, description] = showVerificationStep
        ? [
              t('Verify authentication code'),
              t('Enter the 6-digit code from your authenticator app'),
          ]
        : twoFactorEnabled
          ? [
                t('Two-factor authentication enabled'),
                t(
                    'Two-factor authentication is now enabled. Scan the QR code or enter the setup key in your authenticator app.',
                ),
            ]
          : [
                t('Enable two-factor authentication'),
                t(
                    'To finish enabling two-factor authentication, scan the QR code or enter the setup key in your authenticator app',
                ),
            ];

    return (
        <SheetDialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
            <SheetDialogContent
                title={title}
                description={description}
                closesOnOutsidePress={!showVerificationStep}
                onCloseAutoFocus={(event) => {
                    event.preventDefault();
                    // Not before, or the first step is seen again while the sheet fades.
                    setShowVerificationStep(false);
                    setHasGoneBack(false);
                    onClosed();
                }}
            >
                {showVerificationStep ? (
                    <CodeStep
                        onDone={onClose}
                        onBack={() => {
                            setHasGoneBack(true);
                            setShowVerificationStep(false);
                        }}
                    />
                ) : errors.length > 0 ? (
                    <TwoFactorLoadError
                        errors={errors}
                        onRetry={() => {
                            setHasGoneBack(true);
                            void fetchSetupData();
                        }}
                        autoFocus
                    />
                ) : (
                    <SetupStep
                        qrCodeSvg={qrCodeSvg}
                        manualSetupKey={manualSetupKey}
                        autoFocus={hasGoneBack}
                        buttonText={
                            twoFactorEnabled ? t('Close') : t('Continue')
                        }
                        onNextStep={() =>
                            requiresConfirmation && !twoFactorEnabled
                                ? setShowVerificationStep(true)
                                : onClose()
                        }
                    />
                )}
            </SheetDialogContent>
        </SheetDialog>
    );
}
