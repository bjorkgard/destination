import { Link } from '@inertiajs/react';
import { DrawnPlate } from '@/components/table/tactile-button';
import { t } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import type { LobbyGame } from '@/types/lobby';

/**
 * A game's box on the table, a lid with its name above a label. One link covers all of it. The item stays where it is,
 * for the lamp and the pointer, and the box in it rises.
 */
export function GameBox({ game, isLit }: { game: LobbyGame; isLit: boolean }) {
    const canOpen = game.address !== null;

    return (
        <li
            data-lamp={game.slug}
            className={cn(
                'group/box w-full min-w-0',
                isLit ? 'max-w-md' : 'max-w-72 sm:grow sm:basis-60',
            )}
        >
            <div
                className={cn(
                    'relative isolate rounded-box text-key',
                    // One shadow for each height, faded into each other.
                    'before:pointer-events-none before:absolute before:inset-0 before:rounded-box before:shadow-raised',
                    canOpen && [
                        'transition-transform duration-(--time-lift) ease-out group-hover/box:-translate-y-2 group-has-[a:focus-visible]/box:-translate-y-2',
                        'before:transition-opacity before:duration-(--time-lift) group-hover/box:before:opacity-0 group-has-[a:focus-visible]/box:before:opacity-0',
                        'after:pointer-events-none after:absolute after:inset-0 after:rounded-box after:opacity-0 after:shadow-held after:transition-opacity after:duration-(--time-lift) group-hover/box:after:opacity-100 group-has-[a:focus-visible]/box:after:opacity-100',
                    ],
                )}
            >
                {/* Not positioned, so that the link covers the sides of the box too. */}
                <div className="rounded-box border-t border-r-6 border-b-6 border-l border-t-white border-r-key/25 border-b-key/35 border-l-white bg-card-stock">
                    <div className="grid grid-cols-1 border-b border-key/15">
                        {/* Keeps the lid square, and grows with the name. On a low screen the lit one leaves room for its plate. */}
                        <div
                            aria-hidden
                            className={cn(
                                'col-start-1 row-start-1 aspect-square w-full',
                                isLit && 'max-h-[calc(100svh-22.5rem)]',
                            )}
                        />
                        <h2
                            className={cn(
                                'col-start-1 row-start-1 p-4 wrap-anywhere',
                                isLit ? 'text-title' : 'text-heading',
                            )}
                        >
                            {game.address === null ? (
                                game.name
                            ) : (
                                <Link
                                    href={game.address}
                                    aria-label={t('Play :game', {
                                        game: game.name,
                                    })}
                                    // Down to where the box stood, so that the pointer does not lose it.
                                    className="outline-none after:absolute after:inset-0 after:z-1 after:rounded-box group-hover/box:after:-bottom-2 focus-visible:after:bottom-0 focus-visible:after:focus-table"
                                >
                                    {game.name}
                                </Link>
                            )}
                        </h2>
                    </div>
                    <div className="flex flex-col items-start gap-4 p-4">
                        <p className="text-body">{game.description}</p>
                        {canOpen ? (
                            <DrawnPlate variant={isLit ? 'blue' : 'white'}>
                                {t('Play')}
                            </DrawnPlate>
                        ) : (
                            <p className="text-label">
                                {t('Cannot be opened right now')}
                            </p>
                        )}
                        <div className="text-small">
                            {game.lastPlayed !== null && (
                                <p>
                                    {t('Last played :date', {
                                        date: game.lastPlayed,
                                    })}
                                </p>
                            )}
                            <p>
                                v{game.version}
                                {game.isBeta && (
                                    <strong className="ms-2 font-semibold">
                                        {t('Beta')}
                                    </strong>
                                )}
                            </p>
                        </div>
                    </div>
                </div>
            </div>
        </li>
    );
}
