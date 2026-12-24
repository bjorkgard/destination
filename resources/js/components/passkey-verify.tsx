import type { UrlMethodPair } from '@inertiajs/core';
import { router } from '@inertiajs/react';
import { usePasskeyVerify } from '@laravel/passkeys/react';
import { KeyRound } from 'lucide-react';
import { SheetError } from '@/components/table/sheet-field';
import { TactileButton } from '@/components/table/tactile-button';
import { t } from '@/lib/i18n';
import { profile } from '@/routes';

type Props = {
    routes?: {
        options: UrlMethodPair;
        submit: UrlMethodPair;
    };
    label?: string;
    separator?: string;
};

export default function PasskeyVerify({
    routes,
    label,
    separator,
}: Props = {}) {
    const { verify, isLoading, error, isSupported } = usePasskeyVerify({
        ...(routes && {
            routes: {
                options: routes.options.url,
                submit: routes.submit.url,
            },
        }),
        onSuccess: (response) => {
            router.visit(response.redirect ?? profile.url());
        },
    });

    if (!isSupported) {
        return null;
    }

    return (
        <>
            <div className="flex flex-col gap-2">
                <TactileButton
                    variant="white"
                    isBusy={isLoading}
                    onClick={verify}
                    className="px-2"
                >
                    {/* With large text the icon takes a line of its own, so that a long word still fits. */}
                    <span className="flex flex-wrap items-center justify-center gap-x-2">
                        <KeyRound aria-hidden="true" className="size-4" />
                        <span>{label ?? t('Sign in with a passkey')}</span>
                    </span>
                </TactileButton>
                {error && <SheetError role="alert">{error}</SheetError>}
            </div>

            <div className="flex items-center gap-3 text-small text-ink-soft before:h-px before:grow before:bg-line after:h-px after:grow after:bg-line">
                {separator ?? t('Or continue with email')}
            </div>
        </>
    );
}
