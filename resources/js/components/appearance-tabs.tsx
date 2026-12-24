import { Monitor, Moon, Sun } from 'lucide-react';
import { SheetChoice } from '@/components/table/sheet-choice';
import { useAppearance } from '@/hooks/use-appearance';
import { t } from '@/lib/i18n';

export default function AppearanceTabs() {
    const { appearance, updateAppearance } = useAppearance();

    return (
        <SheetChoice
            label={t('Appearance settings')}
            value={appearance}
            onChange={updateAppearance}
            options={[
                { value: 'light', icon: Sun, label: t('Light') },
                { value: 'dark', icon: Moon, label: t('Dark') },
                { value: 'system', icon: Monitor, label: t('System') },
            ]}
        />
    );
}
