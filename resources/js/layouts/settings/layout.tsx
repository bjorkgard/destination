import { Link, usePage } from '@inertiajs/react';
import { useEffect, useRef, useState } from 'react';
import type { PropsWithChildren } from 'react';
import { SHELL_COLUMN } from '@/components/shell/platform-bar';
import { PaperPanel } from '@/components/table/paper-panel';
import { TableSurface } from '@/components/table/table-surface';
import { useArrival } from '@/hooks/use-arrival';
import { useCurrentUrl } from '@/hooks/use-current-url';
import { t } from '@/lib/i18n';
import { cn, toUrl } from '@/lib/utils';
import { edit as editAppearance } from '@/routes/appearance';
import { edit } from '@/routes/profile';
import { edit as editSecurity } from '@/routes/security';

/** The three pages: their row in the menu, their title, and the topic that the lamp starts on. */
const settingsPages = () => [
    {
        label: t('Profile'),
        href: edit(),
        title: t('Profile settings'),
        firstTopic: 'profile',
    },
    {
        label: t('Security'),
        href: editSecurity(),
        title: t('Security settings'),
        firstTopic: 'password',
    },
    {
        label: t('Appearance and language'),
        href: editAppearance(),
        title: t('Appearance and language'),
        firstTopic: 'appearance',
    },
];

/** The topic that a focused element lies in. A focus elsewhere, also in a pop-up, leaves the lamp where it is. */
export function litTopic(
    focused: Element,
    current: string | null,
): string | null {
    return focused.closest('[data-lamp]')?.getAttribute('data-lamp') ?? current;
}

/** Settings lie on the plain table, one sheet per topic. The lamp stands on the topic that has the focus. */
export default function SettingsLayout({ children }: PropsWithChildren) {
    const { component } = usePage();
    const { isCurrentOrParentUrl } = useCurrentUrl();
    const [lit, setLit] = useState<string | null>(null);
    const [shown, setShown] = useState(component);
    const pages = settingsPages();
    const here = pages.find(({ href }) => isCurrentOrParentUrl(href))!;

    // This layout stays between two settings pages, and the topics of the last one are gone.
    if (shown !== component) {
        setShown(component);
        setLit(null);
    }

    return (
        <TableSurface
            material="plain"
            lamp={{
                target: lit ?? here.firstTopic,
                pool: 'area',
                isDown: false,
            }}
            onFocus={({ target }) =>
                setLit((current) => litTopic(target, current))
            }
            className="grow"
        >
            <div
                className={cn(
                    SHELL_COLUMN,
                    'flex flex-col gap-6 py-6 sm:gap-10 sm:py-10',
                )}
            >
                <PageTitle key={component}>{here.title}</PageTitle>
                <div className="flex flex-col gap-6 sm:gap-10 lg:flex-row lg:gap-16">
                    <nav
                        aria-label={t('Settings')}
                        className="lg:w-60 lg:shrink-0"
                    >
                        <PaperPanel className="flex flex-wrap gap-2 p-2 lg:flex-col">
                            {pages.map((item) => (
                                <Link
                                    key={toUrl(item.href)}
                                    href={item.href}
                                    aria-current={
                                        item === here ? 'page' : undefined
                                    }
                                    className={cn(
                                        'inline-flex min-h-11 items-center rounded-enamel border px-3 py-2 text-label focus-visible:focus-table',
                                        item === here
                                            ? 'border-key bg-enamel-white text-key'
                                            : 'border-transparent text-ink underline-offset-4 hover:underline',
                                    )}
                                >
                                    {item.label}
                                </Link>
                            ))}
                        </PaperPanel>
                    </nav>
                    <div className="flex w-full max-w-[36rem] min-w-0 flex-col gap-6 sm:gap-10">
                        {children}
                    </div>
                </div>
            </div>
        </TableSurface>
    );
}

/** The heading of the topic that the address names by its hash. */
function namedHeading(): HTMLElement | null {
    return (
        document
            .getElementById(window.location.hash.slice(1))
            ?.querySelector<HTMLElement>('h2[tabindex]') ?? null
    );
}

/**
 * It takes the focus after a visit, unless the address names a topic: then that heading has it, and the lamp follows,
 * also after a normal page load. Inertia scrolls to the topic, so no focus here may scroll.
 */
function PageTitle({ children }: { children: string }) {
    const heading = useRef<HTMLHeadingElement>(null);

    useEffect(() => namedHeading()?.focus({ preventScroll: true }), []);

    useArrival(() => {
        if (namedHeading() === null) {
            heading.current?.focus({ preventScroll: true });
        }
    });

    return (
        <h1
            ref={heading}
            tabIndex={-1}
            className="max-w-full self-start rounded-sheet text-title wrap-break-word hyphens-auto outline-none focus-visible:focus-table"
        >
            {children}
        </h1>
    );
}
