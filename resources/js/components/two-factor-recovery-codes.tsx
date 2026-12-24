import { Eye, EyeOff, RefreshCw } from 'lucide-react';
import { useRef, useState } from 'react';
import { AuthForm, FormFailure } from '@/components/auth/auth-form';
import { TactileButton } from '@/components/table/tactile-button';
import { TwoFactorLoadError } from '@/components/two-factor-load-error';
import { regenerateRecoveryCodes } from '@/routes/two-factor';
import { t } from '@/lib/i18n';

/** How many Fortify makes, so that their place is kept while they load. */
const CODE_COUNT = 8;

type Props = {
    recoveryCodesList: string[];
    fetchRecoveryCodes: () => Promise<void>;
    errors: string[];
};

/** The codes are fetched when the player asks to see them, and are in the page only while they are shown. */
export default function TwoFactorRecoveryCodes({
    recoveryCodesList,
    fetchRecoveryCodes,
    errors,
}: Props) {
    const [codesAreVisible, setCodesAreVisible] = useState<boolean>(false);
    const toggle = useRef<HTMLButtonElement>(null);
    const hasCodes = recoveryCodesList.length > 0;
    const isLoading = codesAreVisible && !hasCodes && errors.length === 0;
    const RecoveryCodeIconComponent = codesAreVisible ? EyeOff : Eye;

    const toggleCodesVisibility = () => {
        if (!codesAreVisible) {
            void fetchRecoveryCodes();
        }

        setCodesAreVisible(!codesAreVisible);
    };

    return (
        <div className="flex flex-col gap-4 border-t border-line pt-6">
            <h3 className="text-label">{t('2FA recovery codes')}</h3>
            <p className="text-body text-ink-soft">
                {t(
                    'Recovery codes let you regain access if you lose your 2FA device. Store them in a secure password manager.',
                )}
            </p>
            <div className="flex flex-wrap items-end gap-3">
                <TactileButton
                    ref={toggle}
                    variant="white"
                    className="max-w-full hyphens-auto"
                    onClick={toggleCodesVisibility}
                    aria-expanded={codesAreVisible}
                    aria-controls={
                        codesAreVisible ? 'recovery-codes-section' : undefined
                    }
                >
                    <RecoveryCodeIconComponent
                        className="size-5 shrink-0"
                        aria-hidden
                    />
                    {codesAreVisible
                        ? t('Hide recovery codes')
                        : t('View recovery codes')}
                </TactileButton>
                {hasCodes && codesAreVisible && (
                    <AuthForm
                        {...regenerateRecoveryCodes.form()}
                        options={{ preserveScroll: true }}
                        onSuccess={fetchRecoveryCodes}
                        className="flex flex-col items-start gap-4"
                    >
                        {({ processing, failure }) => (
                            <>
                                <FormFailure kind={failure} />
                                <TactileButton
                                    type="submit"
                                    variant="white"
                                    isBusy={processing}
                                    aria-describedby="regenerate-warning"
                                >
                                    <RefreshCw
                                        className="size-5 shrink-0"
                                        aria-hidden
                                    />
                                    {t('Regenerate codes')}
                                </TactileButton>
                            </>
                        )}
                    </AuthForm>
                )}
            </div>
            {/* Always in the page, so that a text that comes later is announced. */}
            <p role="status" className="sr-only">
                {isLoading && t('Loading recovery codes')}
            </p>
            {codesAreVisible && (
                <div
                    id="recovery-codes-section"
                    className="flex flex-col gap-4"
                >
                    {errors.length > 0 ? (
                        <TwoFactorLoadError
                            errors={errors}
                            onRetry={() => {
                                // The button that was pressed goes away.
                                toggle.current?.focus();
                                void fetchRecoveryCodes();
                            }}
                        />
                    ) : (
                        <>
                            <ul
                                aria-label={t('Recovery codes')}
                                aria-busy={isLoading}
                                className="flex flex-col gap-1 rounded-sheet bg-sheet-soft p-4 font-mono text-body"
                            >
                                {hasCodes
                                    ? recoveryCodesList.map((code) => (
                                          <li key={code}>{code}</li>
                                      ))
                                    : Array.from(
                                          { length: CODE_COUNT },
                                          (_, index) => (
                                              <li key={index} aria-hidden>
                                                  &nbsp;
                                              </li>
                                          ),
                                      )}
                            </ul>
                            <p
                                id="regenerate-warning"
                                className="text-small text-ink-soft"
                            >
                                {t(
                                    'Each recovery code can be used once to access your account and will be removed after use. If you need more, click :button above.',
                                    { button: t('Regenerate codes') },
                                )}
                            </p>
                        </>
                    )}
                </div>
            )}
        </div>
    );
}
