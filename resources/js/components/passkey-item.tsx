import { KeyRound, Trash2 } from 'lucide-react';
import { useRef } from 'react';
import { destroy } from '@/actions/Laravel/Passkeys/Http/Controllers/PasskeyRegistrationController';
import { AuthForm, FormFailure } from '@/components/auth/auth-form';
import { focusTopic } from '@/components/settings-topic';
import {
    SheetDialog,
    SheetDialogClose,
    SheetDialogContent,
    SheetDialogTrigger,
} from '@/components/table/sheet-dialog';
import { TactileButton } from '@/components/table/tactile-button';
import type { Passkey } from '@/types/auth';
import { t } from '@/lib/i18n';

/** One row of the list on the passkeys topic. */
export default function PasskeyItem({ passkey }: { passkey: Passkey }) {
    const removeButton = useRef<HTMLButtonElement>(null);

    return (
        <li className="flex items-center justify-between gap-2 py-3">
            <div className="flex min-w-0 items-center gap-4">
                <KeyRound
                    className="size-5 shrink-0 text-ink-soft"
                    aria-hidden
                />
                <div className="min-w-0">
                    <div className="flex flex-wrap items-baseline gap-x-2">
                        <p className="min-w-0 text-label wrap-anywhere">
                            {passkey.name}
                        </p>
                        {passkey.authenticator && (
                            <span className="text-small text-ink-soft">
                                {passkey.authenticator}
                            </span>
                        )}
                    </div>
                    <p className="text-small text-ink-soft">
                        {t('Added :time', { time: passkey.created_at_diff })}
                        {passkey.last_used_at_diff && (
                            <>
                                {' · '}
                                {t('Last used :time', {
                                    time: passkey.last_used_at_diff,
                                })}
                            </>
                        )}
                    </p>
                </div>
            </div>

            <SheetDialog>
                <SheetDialogTrigger asChild>
                    <button
                        ref={removeButton}
                        type="button"
                        aria-label={t('Remove :name', { name: passkey.name })}
                        className="inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-sheet text-danger-text outline-none hover:bg-sheet-soft focus-visible:focus-table"
                    >
                        <Trash2 className="size-5" aria-hidden />
                    </button>
                </SheetDialogTrigger>
                <SheetDialogContent
                    title={t('Remove passkey')}
                    description={t(
                        'Are you sure you want to remove the ":name" passkey? You will no longer be able to use it to sign in.',
                        { name: passkey.name },
                    )}
                    onCloseAutoFocus={(event) => {
                        // The row went away with the passkey.
                        if (removeButton.current === null) {
                            event.preventDefault();
                            focusTopic('passkeys');
                        }
                    }}
                >
                    <AuthForm
                        {...destroy.form(passkey.id)}
                        options={{ preserveScroll: true }}
                        className="flex flex-col gap-6"
                    >
                        {({ processing, failure }) => (
                            <>
                                <FormFailure kind={failure} />
                                <div className="flex flex-wrap gap-3">
                                    <SheetDialogClose asChild>
                                        <TactileButton variant="white">
                                            {t('Cancel')}
                                        </TactileButton>
                                    </SheetDialogClose>
                                    <TactileButton
                                        type="submit"
                                        variant="red"
                                        className="max-w-full hyphens-auto"
                                        isBusy={processing}
                                    >
                                        {t('Remove passkey')}
                                    </TactileButton>
                                </div>
                            </>
                        )}
                    </AuthForm>
                </SheetDialogContent>
            </SheetDialog>
        </li>
    );
}
