import { Head } from '@inertiajs/react';
import AppearanceTabs from '@/components/appearance-tabs';
import { LanguageTabs } from '@/components/language-switch';
import { SettingsTopic } from '@/components/settings-topic';
import { t } from '@/lib/i18n';

export default function Appearance() {
    return (
        <>
            <Head title={t('Appearance and language')} />

            <SettingsTopic
                name="appearance"
                title={t('Appearance settings')}
                description={t(
                    'Update the appearance settings for your account',
                )}
            >
                <AppearanceTabs />
            </SettingsTopic>

            <SettingsTopic
                name="language"
                title={t('Language')}
                description={t(
                    'Choose the language of the game. It is saved on your account.',
                )}
            >
                <LanguageTabs />
            </SettingsTopic>
        </>
    );
}
