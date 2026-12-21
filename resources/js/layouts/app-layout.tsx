import { usePage } from '@inertiajs/react';
import type { ReactNode } from 'react';
import { LegalLinks } from '@/components/legal-links';
import { pageLinks } from '@/components/shell/page-links';
import { PlatformBar, SHELL_COLUMN } from '@/components/shell/platform-bar';
import { t } from '@/lib/i18n';

/** The platform's frame: the bar, the page and the legal links, all on the room. A guest gets the guest's menu. */
export default function AppLayout({ children }: { children: ReactNode }) {
    const { auth } = usePage().props;

    return (
        <div className="flex min-h-dvh flex-col bg-room text-ink">
            <a
                href="#main"
                className="sr-only rounded-sheet bg-room px-3 py-2 text-label text-ink focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus-visible:focus-table"
            >
                {t('Skip to content')}
            </a>
            <PlatformBar user={auth.user} links={pageLinks()}>
                <main
                    id="main"
                    tabIndex={-1}
                    className="flex grow flex-col outline-none"
                >
                    {children}
                </main>
                <footer className="bg-room text-ink">
                    <LegalLinks
                        className={SHELL_COLUMN}
                        linkClassName="text-small text-ink focus-visible:focus-table"
                    />
                </footer>
            </PlatformBar>
        </div>
    );
}
