import { Link } from '@inertiajs/react';
import { Check } from 'lucide-react';
import type { PropsWithChildren } from 'react';
import Heading from '@/components/heading';
import { TableSheet } from '@/components/shell/table-sheet';
import { useCurrentUrl } from '@/hooks/use-current-url';
import { cn, toUrl } from '@/lib/utils';
import { edit as editAppearance } from '@/routes/appearance';
import { edit } from '@/routes/profile';
import { edit as editSecurity } from '@/routes/security';
import type { NavItem } from '@/types';
import { t } from '@/lib/i18n';

const sidebarNavItems = (): NavItem[] => [
    {
        title: t('Profile'),
        href: edit(),
        icon: null,
    },
    {
        title: t('Security'),
        href: editSecurity(),
        icon: null,
    },
    {
        title: t('Appearance and language'),
        href: editAppearance(),
        icon: null,
    },
];

/** Settings lie on the plain table under the lamp, on one sheet until T24 gives each topic its own. */
export default function SettingsLayout({ children }: PropsWithChildren) {
    const { isCurrentOrParentUrl } = useCurrentUrl();

    return (
        <TableSheet>
            <Heading
                title={t('Settings')}
                description={t('Manage your profile and account settings')}
            />

            <div className="flex flex-col gap-6 lg:flex-row lg:gap-12">
                <aside className="w-full max-w-xl lg:w-48 lg:shrink-0">
                    <nav
                        className="flex flex-col gap-1"
                        aria-label={t('Settings')}
                    >
                        {sidebarNavItems().map((item) => {
                            const isHere = isCurrentOrParentUrl(item.href);

                            return (
                                <Link
                                    key={toUrl(item.href)}
                                    href={item.href}
                                    aria-current={isHere ? 'page' : undefined}
                                    className={cn(
                                        'flex min-h-11 items-center gap-2 rounded-sheet px-3 py-2 text-label text-ink hover:bg-sheet-soft focus-visible:focus-table-inset',
                                        isHere && 'bg-sheet-soft',
                                    )}
                                >
                                    <span className="min-w-0 grow">
                                        {item.title}
                                    </span>
                                    {isHere && (
                                        <Check
                                            className="size-4 shrink-0"
                                            aria-hidden
                                        />
                                    )}
                                </Link>
                            );
                        })}
                    </nav>
                </aside>

                <div className="min-w-0 flex-1 md:max-w-2xl">
                    <section className="max-w-xl space-y-12">
                        {children}
                    </section>
                </div>
            </div>
        </TableSheet>
    );
}
