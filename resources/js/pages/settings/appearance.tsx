import { Head } from '@inertiajs/react';
import AppearanceTabs from '@/components/appearance-tabs';
import Heading from '@/components/heading';
import { LanguageTabs } from '@/components/language-switch';
import { edit as editAppearance } from '@/routes/appearance';
import { t } from '@/lib/i18n';

export default function Appearance() {
    return (
        <>
            <Head title={t('Appearance settings')} />

            <h1 className="sr-only">{t('Appearance settings')}</h1>

            <div className="space-y-6">
                <Heading
                    variant="small"
                    title={t('Appearance settings')}
                    description={t(
                        'Update the appearance settings for your account',
                    )}
                />
                <AppearanceTabs />
            </div>

            <div className="space-y-6">
                <Heading
                    variant="small"
                    title={t('Language')}
                    description={t(
                        'Choose the language of the game. It is saved on your account.',
                    )}
                />
                <LanguageTabs />
            </div>
        </>
    );
}

Appearance.layout = () => ({
    breadcrumbs: [
        {
            title: t('Appearance settings'),
            href: editAppearance(),
        },
    ],
});
