import { Head, router } from '@inertiajs/react';
import { useState } from 'react';
import HandleController from '@/actions/App/Http/Controllers/Settings/HandleController';
import { AuthForm, FormFailure } from '@/components/auth/auth-form';
import { AvatarPicker, HandleField } from '@/components/handle-fields';
import { TactileButton } from '@/components/table/tactile-button';
import TextLink from '@/components/text-link';
import { t } from '@/lib/i18n';
import { logout } from '@/routes';
import type { AvatarOption } from '@/types/player';

/** For an account from before handles, before it plays or opens settings. */
export default function ChooseHandle({ avatars }: { avatars: AvatarOption[] }) {
    const [handle, setHandle] = useState('');

    return (
        <>
            <Head title={t('Choose your handle')} />

            <AuthForm
                {...HandleController.store.form()}
                className="flex flex-col gap-6"
            >
                {({ processing, errors, failure }) => (
                    <>
                        <HandleField
                            required
                            autoFocus
                            value={handle}
                            onChange={(event) => setHandle(event.target.value)}
                            error={errors.handle}
                        />

                        <AvatarPicker
                            avatars={avatars}
                            handle={handle}
                            error={errors.avatar}
                        />

                        <FormFailure kind={failure} />

                        <TactileButton type="submit" isBusy={processing}>
                            {t('Save and continue')}
                        </TactileButton>
                    </>
                )}
            </AuthForm>

            <TextLink
                href={logout()}
                onStart={() => router.clearHistory()}
                className="inline-flex min-h-11 items-center self-start text-body"
            >
                {t('Log out')}
            </TextLink>
        </>
    );
}

ChooseHandle.layout = () => ({
    title: t('Choose your handle'),
    description: t(
        'Players now play under a handle and an avatar. Others see them instead of your name.',
    ),
});
