import { Link } from '@inertiajs/react';
import { lidFiles } from '@/components/lobby/lid-files';
import { DrawnPlate } from '@/components/table/tactile-button';
import { t } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import type { LobbyGame, OpenMatch } from '@/types/lobby';

/** How many open matches show before the visitor asks for the rest. */
const VISIBLE_MATCHES = 3;

/**
 * A game's box on the table, a lid with its name above a label. One link covers all of it. The links of the open
 * matches lie above it. The item stays where it is, for the lamp and the pointer, and the box in it rises.
 */
export function GameBox({ game, isLit }: { game: LobbyGame; isLit: boolean }) {
    const canOpen = game.address !== null;
    const visible = game.openMatches.slice(0, VISIBLE_MATCHES);
    const rest = game.openMatches.slice(VISIBLE_MATCHES);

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
                        <div className="col-start-1 row-start-1 flex flex-col">
                            <h2
                                className={cn(
                                    'p-4 wrap-anywhere',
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
                            <LidPicture slug={game.slug} isLit={isLit} />
                        </div>
                    </div>
                    <div className="flex flex-col items-start gap-4 p-4">
                        <p className="text-body">{game.description}</p>
                        {visible.length > 0 && (
                            <div className="flex w-full flex-col gap-2 [--focus-gap:var(--color-card-stock)]">
                                <MatchList
                                    game={game}
                                    matches={visible}
                                    blueMatch={isLit ? visible[0] : null}
                                />
                                {rest.length > 0 && (
                                    <details>
                                        <summary className="relative z-2 w-fit cursor-pointer rounded-enamel py-3 text-label outline-none focus-visible:focus-table">
                                            {t('Show more')}
                                            <span className="sr-only">
                                                , {game.name}
                                            </span>
                                        </summary>
                                        <MatchList
                                            game={game}
                                            matches={rest}
                                            blueMatch={null}
                                        />
                                    </details>
                                )}
                            </div>
                        )}
                        {canOpen ? (
                            <DrawnPlate
                                variant={
                                    isLit && visible.length === 0
                                        ? 'blue'
                                        : 'white'
                                }
                            >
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

/** The drawing on the lid, whole, in the room that the name leaves. It takes no room of its own, so it never makes the lid higher. */
function LidPicture({ slug, isLit }: { slug: string; isLit: boolean }) {
    const files = lidFiles(slug);

    if (files === null) {
        return null;
    }

    // The room on the lid under a name of one line: 4rem less than the lid, whose height on a low screen is set above.
    const sizes = isLit
        ? 'min(24rem, 100vw - 7rem, 100svh - 26.5rem)'
        : '14rem';

    return (
        <div className="relative grow">
            <picture>
                <source type="image/avif" srcSet={files.avif} sizes={sizes} />
                <img
                    // Before the address, or the browser starts to load at once.
                    loading={isLit ? 'eager' : 'lazy'}
                    sizes={sizes}
                    srcSet={files.webp}
                    src={files.fallback}
                    alt=""
                    // No width: with both sides set, Chrome shows a broken picture as a frame with an icon.
                    className="absolute inset-x-0 bottom-0 mx-auto h-full max-w-full object-contain object-bottom"
                />
            </picture>
        </div>
    );
}

function MatchList({
    game,
    matches,
    blueMatch,
}: {
    game: LobbyGame;
    matches: OpenMatch[];
    /** Null when the blue plate is elsewhere. */
    blueMatch: OpenMatch | null;
}) {
    return (
        <ul className="flex flex-col gap-2">
            {matches.map((match) => (
                <li key={match.address}>
                    <MatchLink
                        game={game}
                        match={match}
                        variant={match === blueMatch ? 'blue' : 'white'}
                    />
                </li>
            ))}
        </ul>
    );
}

/** The way back into a match or a room: a plate, and for a match who plays and how long ago it changed. */
function MatchLink({
    game,
    match,
    variant,
}: {
    game: LobbyGame;
    match: OpenMatch;
    variant: 'blue' | 'white';
}) {
    const plate =
        match.roomCode === null
            ? t('Continue')
            : t('Back to room :code', { code: match.roomCode });
    const details =
        match.roomCode === null
            ? [
                  match.withPeople ? t('With people') : t('Against bots'),
                  match.changed,
              ]
            : [];

    return (
        <Link
            href={match.address}
            aria-label={[plate, game.name, ...details].join(', ')}
            className="relative z-2 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-enamel outline-none focus-visible:focus-table"
        >
            <DrawnPlate variant={variant}>{plate}</DrawnPlate>
            {details.length > 0 && (
                <span className="min-w-0 grow basis-24 text-small">
                    {details.map((detail) => (
                        <span key={detail} className="block">
                            {detail}
                        </span>
                    ))}
                </span>
            )}
        </Link>
    );
}
