import { router, usePage } from '@inertiajs/react';
import type { VisitCallbacks } from '@inertiajs/core';
import { Languages } from 'lucide-react';
import { useShellRequests } from '@/components/shell/use-shell-requests';
import { DropdownMenuItem } from '@/components/ui/dropdown-menu';
import type { Locale } from '@/lib/i18n';
import { t } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { update } from '@/routes/locale';

/** Each language by its own name, so that someone who cannot read the one in use still finds theirs. */
const LANGUAGES: { locale: Locale; name: string }[] = [
    { locale: 'sv', name: 'Svenska' },
    { locale: 'en', name: 'English' },
];

/** The server answers with a full load of the page, since every text on it changes. */
export function switchTo(
    locale: Locale,
    callbacks: Partial<VisitCallbacks> = {},
): void {
    router.put(update.url(), { locale }, callbacks);
}

function useOtherLanguage() {
    const { locale } = usePage().props;

    return LANGUAGES.find((language) => language.locale !== locale)!;
}

/** One press to the other language, for pages without a menu. onSwitch replaces the request, as the bar's does. */
export function LanguageSwitch({
    className,
    busy = false,
    onSwitch = switchTo,
}: {
    className?: string;
    busy?: boolean;
    onSwitch?: (locale: Locale) => void;
}) {
    const other = useOtherLanguage();

    return (
        <button
            type="button"
            lang={other.locale}
            aria-disabled={busy || undefined}
            onClick={() => onSwitch(other.locale)}
            className={cn(
                'inline-flex min-h-11 items-center gap-1.5 rounded-md px-2 text-sm font-medium underline-offset-4 [--game-ring-width:2px] hover:underline focus-visible:focus-table focus-visible:ring-ring',
                className,
            )}
        >
            <Languages className="size-4" aria-hidden />
            {other.name}
        </button>
    );
}

export function LanguageMenuItem({
    className,
    onSwitch = switchTo,
}: {
    className?: string;
    onSwitch?: (locale: Locale) => void;
}) {
    const other = useOtherLanguage();

    return (
        <DropdownMenuItem
            lang={other.locale}
            onSelect={() => onSwitch(other.locale)}
            className={className}
        >
            <Languages className="mr-2" />
            {other.name}
        </DropdownMenuItem>
    );
}

/** Both languages side by side, as the appearance settings show their choices. */
export function LanguageTabs() {
    const { locale } = usePage().props;
    // Inside the bar's frame, it waits for the bar's requests as they wait for it.
    const switchLanguage = useShellRequests()?.switchLanguage ?? switchTo;

    return (
        <div
            role="group"
            aria-label={t('Language')}
            className="inline-flex flex-wrap gap-1 rounded-lg bg-neutral-100 p-1 dark:bg-neutral-800"
        >
            {LANGUAGES.map((language) => (
                <button
                    key={language.locale}
                    type="button"
                    lang={language.locale}
                    aria-pressed={language.locale === locale}
                    onClick={() =>
                        language.locale !== locale &&
                        switchLanguage(language.locale)
                    }
                    className={cn(
                        'flex items-center rounded-md px-3.5 py-1.5 text-sm transition-colors',
                        language.locale === locale
                            ? 'bg-white shadow-xs dark:bg-neutral-700 dark:text-neutral-100'
                            : 'text-neutral-500 hover:bg-neutral-200/60 hover:text-black dark:text-neutral-400 dark:hover:bg-neutral-700/60',
                    )}
                >
                    {language.name}
                </button>
            ))}
        </div>
    );
}
