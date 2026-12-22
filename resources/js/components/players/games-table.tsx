import { Link, usePage } from '@inertiajs/react';
import { GameLid } from '@/components/players/game-lid';
import { ViewHeading } from '@/components/players/view-heading';
import { t, tc } from '@/lib/i18n';
import { gameAddress, winRate } from '@/lib/profile';
import type { PlayedGame, Split } from '@/types/profile';

const figureClass = 'py-3 pe-4 text-start tabular-nums max-sm:hidden';

/** Every played game with its numbers in the split shown. On a phone the numbers stand under the name instead. */
export function GamesTable({
    games,
    split,
}: {
    games: PlayedGame[];
    split: Split;
}) {
    return (
        <section className="flex flex-col gap-2">
            <ViewHeading className="self-start">
                {t('Games played')}
            </ViewHeading>
            <table className="w-full text-body">
                <thead className="text-small text-ink-soft">
                    <tr>
                        <th scope="col" className="text-start font-normal">
                            <span className="sr-only">{t('Game')}</span>
                        </th>
                        {[t('Games'), t('Wins'), t('Win rate')].map((label) => (
                            <th
                                key={label}
                                scope="col"
                                className="w-px pe-4 pb-2 text-start font-normal whitespace-nowrap max-sm:hidden"
                            >
                                {label}
                            </th>
                        ))}
                    </tr>
                </thead>
                <tbody>
                    {games.map((game) => (
                        <GameRow key={game.slug} game={game} split={split} />
                    ))}
                </tbody>
            </table>
        </section>
    );
}

function GameRow({ game, split }: { game: PlayedGame; split: Split }) {
    const { url } = usePage();
    const { games, wins } = game[split];
    const rate = winRate({ games, wins });
    const noGames =
        split === 'people'
            ? t('No games with people')
            : t('No games against bots');

    return (
        <tr className="relative border-t border-line last:border-b hover:bg-sheet-soft">
            <th scope="row" className="py-3 pe-4 text-start font-normal">
                <span className="flex items-center gap-4">
                    <GameLid slug={game.slug} name={game.name} />
                    <span className="flex min-w-0 flex-col">
                        {/* The link covers the whole row. */}
                        <Link
                            href={gameAddress(url, game.slug)}
                            preserveState
                            preserveScroll
                            className="font-semibold wrap-anywhere outline-none after:absolute after:inset-0 focus-visible:after:focus-table-inset"
                        >
                            {game.name}
                        </Link>
                        <span className="text-small tabular-nums sm:hidden">
                            {games === 0
                                ? noGames
                                : [
                                      tc(':count game|:count games', games),
                                      tc(':count win|:count wins', wins),
                                      rate,
                                  ].join(', ')}
                        </span>
                        <span className="text-small text-ink-soft">
                            {t('Last played :date', { date: game.lastPlayed })}
                        </span>
                    </span>
                </span>
            </th>
            {games === 0 ? (
                <td
                    colSpan={3}
                    className="py-3 text-start text-small text-ink-soft max-sm:hidden"
                >
                    {noGames}
                </td>
            ) : (
                <>
                    <td className={figureClass}>{games}</td>
                    <td className={figureClass}>{wins}</td>
                    <td className={figureClass}>{rate}</td>
                </>
            )}
        </tr>
    );
}
