import { usePasskeyRegister } from '@laravel/passkeys/react';
import { useState } from 'react';
import { SheetError, SheetField } from '@/components/table/sheet-field';
import { TactileButton } from '@/components/table/tactile-button';
import { Input } from '@/components/ui/input';
import { t } from '@/lib/i18n';

/** After the browser and the device, such as "Chrome on Mac". */
function suggestedName(): string {
    const ua = navigator.userAgent;

    const browser = [
        { pattern: /Edg|Edge/, name: 'Edge' },
        { pattern: /OPR|Opera|OPiOS/, name: 'Opera' },
        { pattern: /Firefox|FxiOS/, name: 'Firefox' },
        { pattern: /Chrome|CriOS/, name: 'Chrome' },
        { pattern: /Safari/, name: 'Safari' },
    ].find(({ pattern }) => pattern.test(ua))?.name;

    const os = [
        { pattern: /iPhone/, name: 'iPhone' },
        { pattern: /iPad|Macintosh(?=.*Mobile)/, name: 'iPad' },
        { pattern: /Android/, name: 'Android' },
        { pattern: /Mac/, name: 'Mac' },
        { pattern: /Windows/, name: 'Windows' },
    ].find(({ pattern }) => pattern.test(ua))?.name;

    return [browser, os].filter(Boolean).join(' on ') || '';
}

type Props = {
    onSuccess: () => void;
    /** The form goes away, and with it the button that was pressed. */
    onClose: () => void;
};

export default function PasskeyRegistration({ onSuccess, onClose }: Props) {
    const [showForm, setShowForm] = useState(false);
    const { isSupported } = usePasskeyRegister();

    const close = () => {
        setShowForm(false);
        onClose();
    };

    if (!isSupported) {
        return (
            <p className="text-body text-ink-soft">
                {t('Passkeys are not supported in this browser.')}
            </p>
        );
    }

    if (!showForm) {
        return (
            <TactileButton
                variant="white"
                className="max-w-full self-start hyphens-auto"
                onClick={() => setShowForm(true)}
            >
                {t('Add passkey')}
            </TactileButton>
        );
    }

    return (
        <RegistrationForm
            onSuccess={() => {
                close();
                onSuccess();
            }}
            onCancel={close}
        />
    );
}

/** Mounted each time it opens, so that a new try starts with the suggested name and no old error. */
function RegistrationForm({
    onSuccess,
    onCancel,
}: {
    onSuccess: () => void;
    onCancel: () => void;
}) {
    const [name, setName] = useState(suggestedName);
    const { register, isLoading, error } = usePasskeyRegister({ onSuccess });

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();

        if (!name.trim()) {
            return;
        }

        await register(name);
    };

    return (
        <form onSubmit={handleSubmit} className="flex flex-col gap-6">
            <SheetField
                id="passkey-name"
                label={t('Passkey name')}
                help={t('A name helps you identify this passkey later.')}
            >
                {(control) => (
                    <Input
                        {...control}
                        type="text"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder={t('e.g., MacBook Pro, iPhone')}
                        autoFocus
                    />
                )}
            </SheetField>

            {error && <SheetError role="alert">{error}</SheetError>}

            <div className="flex flex-wrap gap-3">
                <TactileButton
                    type="submit"
                    className="max-w-full hyphens-auto"
                    isBusy={isLoading}
                    isDisabled={!name.trim()}
                >
                    {t('Register passkey')}
                </TactileButton>
                <TactileButton variant="white" onClick={onCancel}>
                    {t('Cancel')}
                </TactileButton>
            </div>
        </form>
    );
}
