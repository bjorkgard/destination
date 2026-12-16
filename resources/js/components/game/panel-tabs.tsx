import { Layers, List, Route, Ticket, Trophy, Users } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useEffect, useRef } from 'react';
import type { KeyboardEvent } from 'react';
import { focusRing } from '@/components/game/controls';
import { isChoosingTrips, isWaiting } from '@/lib/game';
import { cn } from '@/lib/utils';
import type { GameData } from '@/types/game';
import { t } from '@/lib/i18n';

export const PANEL_ID = 'panel';

/** "moves" holds what the phase asks for: cards to draw, trips to choose or the results. */
export type Tab = 'moves' | 'routes' | 'cards' | 'trips' | 'players';

export function tabId(tab: Tab): string {
    return `tab-${tab}`;
}

function tabsFor(
    game: GameData,
    isDesktop: boolean,
): { tab: Tab; label: string; icon: LucideIcon }[] {
    const { phase } = game.view;
    // Another person can be choosing trips too. Only at the start does everyone.
    const isChoosing =
        phase === 'starting_trips' ||
        (isChoosingTrips(phase) && !isWaiting(game));
    const moves =
        phase === 'finished'
            ? { label: t('Results'), icon: Trophy }
            : isChoosing
              ? { label: t('Choose'), icon: Ticket }
              : { label: t('Draw'), icon: Layers };

    return [
        { tab: 'moves', ...moves },
        { tab: 'routes', label: t('Routes'), icon: Route },
        // Large screens always show the cards and the players beside the tabs.
        ...(isDesktop
            ? []
            : [{ tab: 'cards' as const, label: t('Cards'), icon: List }]),
        { tab: 'trips', label: t('Trips'), icon: Ticket },
        {
            tab: 'players',
            label: isDesktop ? t('Log') : t('Players'),
            icon: Users,
        },
    ];
}

export function PanelTabs({
    game,
    isDesktop,
    active,
    onSelect,
}: {
    game: GameData;
    isDesktop: boolean;
    active: Tab;
    onSelect: (tab: Tab) => void;
}) {
    const tabs = tabsFor(game, isDesktop);
    const bar = useRef<HTMLDivElement>(null);

    // Where the page scrolls, focus scrolling stops above the bar (app.css). Its height grows with the text.
    useEffect(() => {
        const root = document.documentElement;
        const observer = new ResizeObserver(([entry]) =>
            root.style.setProperty(
                '--tab-bar-height',
                `${entry.borderBoxSize[0].blockSize}px`,
            ),
        );

        observer.observe(bar.current!);

        return () => {
            observer.disconnect();
            root.style.removeProperty('--tab-bar-height');
        };
    }, []);

    function handleKeyDown(event: KeyboardEvent) {
        const index = tabs.findIndex(({ tab }) => tab === active);
        const target = {
            ArrowLeft: (index - 1 + tabs.length) % tabs.length,
            ArrowRight: (index + 1) % tabs.length,
            Home: 0,
            End: tabs.length - 1,
        }[event.key];

        if (target === undefined) {
            return;
        }

        event.preventDefault();
        onSelect(tabs[target].tab);
        document.getElementById(tabId(tabs[target].tab))?.focus();
    }

    return (
        <div
            ref={bar}
            role="tablist"
            aria-label={t('Game panels')}
            onKeyDown={handleKeyDown}
            className="flex shrink-0 overflow-x-auto border-border bg-white max-lg:border-t max-lg:pb-[env(safe-area-inset-bottom)] lg:border-y short:sticky short:bottom-0 short:z-10"
        >
            {tabs.map(({ tab, label, icon: Icon }) => {
                const isActive = tab === active;

                return (
                    <button
                        key={tab}
                        type="button"
                        role="tab"
                        id={tabId(tab)}
                        aria-selected={isActive}
                        aria-controls={PANEL_ID}
                        tabIndex={isActive ? 0 : -1}
                        onClick={() => onSelect(tab)}
                        className={cn(
                            'flex min-h-14 min-w-fit flex-1 flex-col items-center justify-center gap-0.5 border-y-3 border-transparent text-xs font-medium text-game-muted transition-colors hover:bg-game-tint lg:min-h-12 lg:text-sm',
                            focusRing,
                            'focus-visible:ring-offset-0 focus-visible:ring-inset',
                            isActive && 'border-t-game-blue text-game-blue',
                        )}
                    >
                        {!isDesktop && <Icon className="size-5" aria-hidden />}
                        {label}
                    </button>
                );
            })}
        </div>
    );
}
