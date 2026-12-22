import { History, TriangleAlert, WifiOff } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useEffect, useRef } from 'react';
import type { ComponentProps, ReactNode } from 'react';
import { GameButton, focusRing } from '@/components/game/controls';
import type { StartError } from '@/hooks/use-start-game';
import type { VisitError } from '@/hooks/use-visit';
import { cn } from '@/lib/utils';
import { t } from '@/lib/i18n';

const expired = () =>
    t('This page has been open too long. Load it again to continue.');

export function Banner({
    tone,
    icon: Icon,
    isAlert = true,
    children,
    action,
}: {
    tone: 'danger' | 'warning';
    icon: LucideIcon;
    isAlert?: boolean;
    children: ReactNode;
    action?: ReactNode;
}) {
    return (
        <div
            role={isAlert ? 'alert' : undefined}
            className={cn(
                'flex min-h-11 items-center gap-3 px-4 text-sm text-game-navy max-[20rem]:flex-wrap',
                tone === 'danger'
                    ? 'bg-game-danger-tint'
                    : 'bg-game-warning-tint',
            )}
        >
            <Icon
                aria-hidden
                className={cn(
                    'size-5 shrink-0',
                    tone === 'danger' && 'text-game-danger',
                )}
            />
            <p className="flex-1 py-2">{children}</p>
            {action}
        </div>
    );
}

export function BannerButton(props: ComponentProps<typeof GameButton>) {
    return (
        <GameButton
            variant="outline"
            className="my-1 shrink-0 text-sm"
            {...props}
        />
    );
}

function startErrorText(error: StartError): string {
    switch (error) {
        case 'offline':
            return t(
                'No connection. The game has not started. Check your connection and try again.',
            );
        case 'server':
            return t(
                'Something went wrong. The game could not start. Try again.',
            );
        case 'rejected':
            return t('Choose 1 to 4 opponents and a level for each.');
        case 'expired':
            return expired();
        case 'unconfirmed':
            return t(
                'No connection. We could not confirm that the game started. Try again.',
            );
    }
}

/** Why a game could not start. */
export function StartErrorBanner({ error }: { error: StartError }) {
    return (
        <FocusedBanner
            cause={error}
            isOffline={error === 'offline' || error === 'unconfirmed'}
            isExpired={error === 'expired'}
        >
            {startErrorText(error)}
        </FocusedBanner>
    );
}

/** What to say for each way a visit can fail. Without a text, "unconfirmed" is "offline" and anything else is "server". */
export type VisitErrorTexts = { offline: string; server: string } & Partial<
    Record<Exclude<VisitError['kind'], 'expired'>, string>
>;

/** Why the request of a form or a button failed. */
export function VisitErrorBanner({
    error,
    texts,
}: {
    error: VisitError;
    texts: VisitErrorTexts;
}) {
    const isOffline = error.kind === 'offline' || error.kind === 'unconfirmed';

    return (
        <FocusedBanner
            cause={error}
            isOffline={isOffline}
            isExpired={error.kind === 'expired'}
            isOutdated={error.kind === 'outdated'}
        >
            {error.kind === 'expired'
                ? expired()
                : (texts[error.kind] ??
                  (isOffline ? texts.offline : texts.server))}
        </FocusedBanner>
    );
}

/** An error beside the button that caused it. It takes the focus when it appears. */
function FocusedBanner({
    cause,
    isOffline,
    isExpired,
    isOutdated = false,
    children,
}: {
    cause: unknown;
    isOffline: boolean;
    isExpired: boolean;
    /** Nothing failed for certain. The page shows something new. */
    isOutdated?: boolean;
    children: string;
}) {
    const banner = useRef<HTMLDivElement>(null);

    useEffect(() => banner.current?.focus(), [cause]);

    return (
        <div
            ref={banner}
            tabIndex={-1}
            className={cn('overflow-hidden rounded-lg', focusRing)}
        >
            <Banner
                tone={isOutdated ? 'warning' : 'danger'}
                icon={
                    isOffline ? WifiOff : isOutdated ? History : TriangleAlert
                }
                action={
                    isExpired && (
                        <GameButton
                            variant="ghost"
                            onClick={() => window.location.reload()}
                        >
                            {t('Load')}
                        </GameButton>
                    )
                }
            >
                {children}
            </Banner>
        </div>
    );
}
