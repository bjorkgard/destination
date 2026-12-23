import { Head, usePage } from '@inertiajs/react';
import { GameBox } from '@/components/lobby/game-box';
import { LobbySheet } from '@/components/lobby/lobby-sheet';
import { shownName } from '@/components/shell/menu-rows';
import { SHELL_COLUMN } from '@/components/shell/platform-bar';
import { SheetHeading } from '@/components/shell/table-sheet';
import { TableSurface } from '@/components/table/table-surface';
import { t } from '@/lib/i18n';
import { orderGames } from '@/lib/lobby';
import { cn } from '@/lib/utils';
import type { LobbyProps } from '@/types/lobby';

/** The table between games: the boxes, with the lamp on the first, and one sheet with the visitor's own results. */
export default function Lobby({ games, statistics }: LobbyProps) {
    const { user } = usePage().props.auth;
    const boxes = orderGames(
        games,
        statistics?.played.map(({ slug }) => slug) ?? [],
    );
    const lit = boxes.at(0);

    return (
        <>
            <Head title={t('Lobby')} />
            <TableSurface
                lamp={
                    lit === undefined
                        ? null
                        : { target: lit.slug, pool: 'area', isDown: false }
                }
                className="grow"
            >
                <div
                    className={cn(
                        SHELL_COLUMN,
                        'flex flex-col gap-6 py-6 sm:gap-10 sm:py-10',
                    )}
                >
                    <SheetHeading className="mb-0 max-w-max text-title">
                        {user === null
                            ? t('Choose a game')
                            : t('Hi :name', { name: shownName(user) })}
                    </SheetHeading>
                    <div className="flex flex-col gap-6 sm:gap-10 lg:flex-row lg:items-start">
                        {boxes.length > 0 && (
                            <ul className="flex min-w-0 grow flex-col gap-6 sm:flex-row sm:flex-wrap sm:items-start sm:gap-10">
                                {boxes.map((game) => (
                                    <GameBox
                                        key={game.slug}
                                        game={game}
                                        isLit={game === lit}
                                    />
                                ))}
                            </ul>
                        )}
                        <LobbySheet
                            isGuest={user === null}
                            isUnverified={user?.email_verified_at === null}
                            hasGames={boxes.length > 0}
                            statistics={statistics}
                        />
                    </div>
                </div>
            </TableSurface>
        </>
    );
}
