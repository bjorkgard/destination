import type { PageAppearance } from '@/hooks/use-appearance';
import type { Locale } from '@/lib/i18n';
import type { Auth } from '@/types/auth';

declare module 'react' {
    interface InputHTMLAttributes<T> {
        passwordrules?: string;
    }
}

declare module '@inertiajs/core' {
    export interface InertiaConfig {
        sharedPageProps: {
            name: string;
            auth: Auth;
            pageAppearance: PageAppearance;
            locale: Locale;
            translations: { locale: Locale; texts: Record<string, string> };
            sidebarOpen: boolean;
            [key: string]: unknown;
        };
    }
}
