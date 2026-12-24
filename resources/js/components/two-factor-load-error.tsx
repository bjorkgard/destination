import { SheetError } from '@/components/table/sheet-field';
import { TactileButton } from '@/components/table/tactile-button';
import { t } from '@/lib/i18n';

/** What could not be fetched, with another try. */
export function TwoFactorLoadError({
    errors,
    onRetry,
    autoFocus,
}: {
    errors: string[];
    onRetry: () => void;
    /** For when it replaces the button that had the focus. */
    autoFocus?: boolean;
}) {
    return (
        <div className="flex flex-col items-start gap-4">
            <div role="alert" className="flex flex-col gap-2">
                {[...new Set(errors)].map((error) => (
                    <SheetError key={error}>{error}</SheetError>
                ))}
            </div>
            <TactileButton
                variant="white"
                onClick={onRetry}
                autoFocus={autoFocus}
            >
                {t('Try again')}
            </TactileButton>
        </div>
    );
}
