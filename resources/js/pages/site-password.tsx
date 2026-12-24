import { Head } from '@inertiajs/react';
import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { FormFailure } from '@/components/auth/auth-form';
import { LanguageSwitch } from '@/components/language-switch';
import PasswordInput from '@/components/password-input';
import { BarName, SHELL_COLUMN } from '@/components/shell/platform-bar';
import { SheetField } from '@/components/table/sheet-field';
import { TactileButton } from '@/components/table/tactile-button';
import { useVisit } from '@/hooks/use-visit';
import AuthLayout from '@/layouts/auth-layout';
import { t } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { store } from '@/routes/site-password';

/** Its bar has no links, because every address leads back here until the password is right. */
export default function SitePassword() {
    const [password, setPassword] = useState('');
    const { visit, pending, error } = useVisit();
    const input = useRef<HTMLInputElement>(null);
    const passwordError =
        error?.kind === 'rejected' ? error.messages.password : undefined;

    // The error goes away at the next try, so the same one twice moves the focus twice.
    useEffect(() => {
        if (passwordError !== undefined) {
            input.current?.focus();
        }
    }, [passwordError]);

    function handleSubmit(event: FormEvent) {
        event.preventDefault();
        visit('password', store(), { data: { password } });
    }

    return (
        <div className="flex min-h-dvh flex-col bg-room text-ink">
            <Head title={t('Password')} />
            <header
                className={cn(
                    SHELL_COLUMN,
                    'flex min-h-14 flex-wrap items-center gap-x-4 sm:min-h-16',
                )}
            >
                <BarName />
                <LanguageSwitch className="ms-auto text-label" />
            </header>
            <main className="flex grow flex-col">
                <AuthLayout title={t('This game is in testing')}>
                    <form
                        onSubmit={handleSubmit}
                        className="flex flex-col gap-6"
                    >
                        <SheetField
                            id="site-password"
                            label={t('Password')}
                            help={t('Enter the password you were given.')}
                            error={passwordError}
                        >
                            {(control) => (
                                <PasswordInput
                                    {...control}
                                    ref={input}
                                    name="password"
                                    value={password}
                                    onChange={(event) =>
                                        setPassword(event.target.value)
                                    }
                                    autoComplete="current-password"
                                    autoFocus
                                />
                            )}
                        </SheetField>

                        {passwordError === undefined && (
                            <FormFailure kind={error?.kind ?? null} />
                        )}

                        <TactileButton type="submit" isBusy={pending !== null}>
                            {t('Continue')}
                        </TactileButton>
                    </form>
                </AuthLayout>
            </main>
        </div>
    );
}
