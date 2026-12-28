import { Head, usePage } from '@inertiajs/react';
import { useId } from 'react';
import { LandingGameBox } from '@/components/landing/game-box';
import type { LandingGame } from '@/components/landing/game-box';
import { LandingHero } from '@/components/landing/hero';
import type { LandingScene, LandingVisitor } from '@/components/landing/hero';
import { shownName } from '@/components/shell/menu-rows';
import { SHELL_COLUMN } from '@/components/shell/platform-bar';
import { PaperPanel } from '@/components/table/paper-panel';
import { TableSurface } from '@/components/table/table-surface';
import { t } from '@/lib/i18n';
import { cn } from '@/lib/utils';

export type LandingProps = Omit<LandingVisitor, 'name'> & {
    games: LandingGame[];
    scene: LandingScene;
};

/** The front door: the table with the ways in, what Game Room is and the public games. */
export default function Landing({
    games,
    isReturningGuest,
    playAddress,
    scene,
}: LandingProps) {
    const { user } = usePage().props.auth;
    const gamesHeading = useId();
    // As orderGames() puts them in the lobby for a visitor who has played nothing.
    const boxes = games.toSorted((a, b) => a.name.localeCompare(b.name, 'sv'));

    return (
        <>
            <Head title={t('Play board games online')} />
            <LandingHero
                scene={scene}
                name={user && shownName(user)}
                isReturningGuest={isReturningGuest}
                playAddress={playAddress}
            />
            {/* Without texture and lamp: the picture above holds the one pool of light of the page. */}
            <TableSurface material="plain" className="grow">
                <div
                    className={cn(
                        SHELL_COLUMN,
                        'flex flex-col items-start gap-6 py-6 sm:gap-10 sm:py-10',
                    )}
                >
                    <PaperPanel className="p-6">
                        <h2 className="text-heading">
                            {t('What is Game Room?')}
                        </h2>
                        {/* 68 letters at most: a letter is narrower than the 0 that ch measures. */}
                        <p className="mt-2 max-w-[48ch] text-body">
                            {boxes.length > 0
                                ? t(
                                      'Board games in your browser. Play against bots, or send a link to your friends and play together. You can play as a guest, without an account.',
                                  )
                                : t(
                                      'Board games in your browser. Play against bots, or send a link to your friends and play together.',
                                  )}
                        </p>
                    </PaperPanel>
                    {boxes.length > 0 && (
                        <section
                            aria-labelledby={gamesHeading}
                            className="w-full"
                        >
                            <h2 id={gamesHeading} className="text-title">
                                {t('Games to play')}
                            </h2>
                            <ul className="mt-6 flex flex-wrap items-start gap-6 sm:gap-10">
                                {boxes.map((game) => (
                                    <LandingGameBox
                                        key={game.slug}
                                        game={game}
                                        isOnly={boxes.length === 1}
                                    />
                                ))}
                            </ul>
                        </section>
                    )}
                </div>
            </TableSurface>
        </>
    );
}
