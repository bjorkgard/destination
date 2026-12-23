import { useState } from 'react';
import { KeyNumber, SplitChoice } from '@/components/players/split-numbers';
import { PaperPanel } from '@/components/table/paper-panel';
import TextLink from '@/components/text-link';
import { t } from '@/lib/i18n';
import { shownSplit, splitLine, winRate } from '@/lib/profile';
import { register } from '@/routes';
import { notice } from '@/routes/verification';
import type { LobbyStatistics } from '@/types/lobby';
import type { Split } from '@/types/profile';

/** The one sheet of the lobby. Nothing for a player with a confirmed email and no finished matches, unless there are no games to show. */
export function LobbySheet({
    isGuest,
    isUnverified,
    hasGames,
    statistics,
}: {
    isGuest: boolean;
    /** A player who has not confirmed their email. Signing up leads here, and the profile needs a confirmed one. */
    isUnverified: boolean;
    hasGames: boolean;
    statistics: LobbyStatistics | null;
}) {
    if (hasGames && !isGuest && !isUnverified && statistics === null) {
        return null;
    }

    return (
        <PaperPanel className="flex w-full max-w-md flex-col gap-6 p-4 sm:p-6 lg:w-80 lg:shrink-0 xl:w-90">
            {!hasGames && (
                <p className="text-body">
                    {t('There are no games to play right now.')}
                </p>
            )}
            {statistics !== null && <Statistics statistics={statistics} />}
            {isUnverified && (
                <TextLink
                    href={notice()}
                    className="inline-flex min-h-11 items-center self-start text-body"
                >
                    {t('Verify your email address')}
                </TextLink>
            )}
            {isGuest && (
                <div>
                    {statistics !== null && (
                        <p className="text-body">
                            {t('Each finished game is kept here for 90 days.')}
                        </p>
                    )}
                    <TextLink
                        href={register()}
                        className="inline-flex min-h-11 items-center text-body"
                    >
                        {t('Create an account to keep your stats')}
                    </TextLink>
                </div>
            )}
        </PaperPanel>
    );
}

function Statistics({ statistics }: { statistics: LobbyStatistics }) {
    const [choice, setChoice] = useState<Split | null>(null);
    const split = shownSplit(statistics, choice);
    const { games, wins } = statistics[split];

    return (
        <section className="flex flex-col gap-4">
            <h2 className="text-heading">{t('Your statistics')}</h2>
            <SplitChoice
                statistics={statistics}
                split={split}
                onChange={setChoice}
                fillsWidth
            />
            <dl className="flex flex-wrap gap-x-6 gap-y-4">
                <KeyNumber label={t('Games')}>{games}</KeyNumber>
                <KeyNumber label={t('Wins')}>{wins}</KeyNumber>
                <KeyNumber label={t('Win rate')}>
                    {winRate({ games, wins })}
                </KeyNumber>
            </dl>
            {statistics.played.length > 1 && (
                <ul>
                    {statistics.played.map((game) => (
                        <li
                            key={game.slug}
                            className="border-t border-line py-3 last:pb-0"
                        >
                            <p className="text-label wrap-anywhere">
                                {game.name}
                            </p>
                            <p className="text-small text-ink-soft tabular-nums">
                                {splitLine(game[split], split)}
                            </p>
                        </li>
                    ))}
                </ul>
            )}
        </section>
    );
}
