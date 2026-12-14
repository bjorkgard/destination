import { TriangleAlert, WifiOff } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import { GameButton, focusRing } from '@/components/game/controls';
import type { StartError } from '@/hooks/use-start-game';
import { cn } from '@/lib/utils';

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
                'flex min-h-11 items-center gap-3 px-4 text-sm',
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

const START_ERRORS: Record<StartError, string> = {
    offline:
        'No connection. The game has not started. Check your connection and try again.',
    server: 'Something went wrong. The game could not start. Try again.',
    rejected: 'Choose 1 to 4 opponents and a level for each.',
    expired: 'This page has been open too long. Load it again to continue.',
};

/** Why a game could not start. It takes the focus when it appears. */
export function StartErrorBanner({ error }: { error: StartError }) {
    const banner = useRef<HTMLDivElement>(null);

    useEffect(() => banner.current?.focus(), [error]);

    return (
        <div
            ref={banner}
            tabIndex={-1}
            className={cn('overflow-hidden rounded-lg', focusRing)}
        >
            <Banner
                tone="danger"
                icon={error === 'offline' ? WifiOff : TriangleAlert}
                action={
                    error === 'expired' && (
                        <GameButton
                            variant="ghost"
                            onClick={() => window.location.reload()}
                        >
                            Load
                        </GameButton>
                    )
                }
            >
                {START_ERRORS[error]}
            </Banner>
        </div>
    );
}
