import { router } from '@inertiajs/react';
import PasskeyItem from '@/components/passkey-item';
import PasskeyRegistration from '@/components/passkey-register';
import { SettingsTopic, focusTopic } from '@/components/settings-topic';
import type { Passkey } from '@/types/auth';
import { t } from '@/lib/i18n';

export type Props = {
    canManagePasskeys?: boolean;
    passkeys?: Passkey[];
};

export default function ManagePasskeys(props: Props) {
    const passkeys = props.passkeys ?? [];

    if (!(props.canManagePasskeys ?? false)) {
        return null;
    }

    return (
        <SettingsTopic
            name="passkeys"
            title={t('Passkeys')}
            description={t('Manage your passkeys for passwordless sign-in')}
        >
            {passkeys.length > 0 ? (
                <ul className="divide-y divide-line border-y border-line">
                    {passkeys.map((passkey) => (
                        <PasskeyItem key={passkey.id} passkey={passkey} />
                    ))}
                </ul>
            ) : (
                <div className="border-y border-line py-6">
                    <p className="text-label">{t('No passkeys yet')}</p>
                    <p className="text-body text-ink-soft">
                        {t('Add a passkey to sign in without a password')}
                    </p>
                </div>
            )}

            <PasskeyRegistration
                onSuccess={() => router.reload()}
                onClose={() => focusTopic('passkeys')}
            />
        </SettingsTopic>
    );
}
