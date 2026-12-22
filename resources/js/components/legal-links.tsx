import { Link } from '@inertiajs/react';
import { t } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { credits, privacy, terms } from '@/routes/legal';

/** The privacy notice, the terms and the credits, for the platform footer and the landing page. */
export function LegalLinks({
    className,
    linkClassName,
}: {
    className?: string;
    linkClassName?: string;
}) {
    const links = [
        { href: privacy(), title: t('Privacy notice') },
        { href: terms(), title: t('Terms') },
        { href: credits(), title: t('Credits') },
    ];

    return (
        <nav
            aria-label={t('About Game Room')}
            className={cn('flex flex-wrap gap-x-4', className)}
        >
            {links.map((link) => (
                <Link
                    key={link.title}
                    href={link.href}
                    className={cn(
                        'inline-flex min-h-11 items-center rounded-sm text-sm underline underline-offset-4',
                        linkClassName,
                    )}
                >
                    {link.title}
                </Link>
            ))}
        </nav>
    );
}
