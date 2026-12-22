import { Form, Head, router } from '@inertiajs/react';
import { useState } from 'react';
import HandleController from '@/actions/App/Http/Controllers/Settings/HandleController';
import { AvatarPicker, HandleField } from '@/components/handle-fields';
import TextLink from '@/components/text-link';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { logout } from '@/routes';
import type { AvatarOption } from '@/types/player';
import { t } from '@/lib/i18n';

/** For an account from before handles, before it plays or opens settings. */
export default function ChooseHandle({ avatars }: { avatars: AvatarOption[] }) {
    const [handle, setHandle] = useState('');

    return (
        <>
            <Head title={t('Choose your handle')} />
            <Form
                {...HandleController.store.form()}
                disableWhileProcessing
                className="flex flex-col gap-6"
            >
                {({ processing, errors }) => (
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
                        <Button type="submit" className="w-full">
                            {processing && <Spinner />}
                            {t('Save and continue')}
                        </Button>
                        <TextLink
                            href={logout()}
                            onStart={() => router.clearHistory()}
                            className="mx-auto block text-sm"
                        >
                            {t('Log out')}
                        </TextLink>
                    </>
                )}
            </Form>
        </>
    );
}

ChooseHandle.layout = () => ({
    title: t('Choose your handle'),
    description: t(
        'Players now play under a handle and an avatar. Others see them instead of your name.',
    ),
});
