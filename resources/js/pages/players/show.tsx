import { Head, Link, usePage } from '@inertiajs/react';
import { Globe, Lock } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { VisitErrorBanner } from '@/components/game/banner';
import { PlayerAvatar } from '@/components/players/avatar';
import { GameLid } from '@/components/players/game-lid';
import { GameMenu } from '@/components/players/game-menu';
import { gameParts } from '@/components/players/game-parts';
import { GamesTable } from '@/components/players/games-table';
import { PartBoundary } from '@/components/players/part-boundary';
import { PointsChart } from '@/components/players/points-chart';
import { ProfilePart } from '@/components/players/profile-part';
import { KeyNumber, SplitChoice } from '@/components/players/split-numbers';
import {
    ViewHeading,
    focusViewHeading,
} from '@/components/players/view-heading';
import { SheetHeading, TableSheet } from '@/components/shell/table-sheet';
import { TactileButton } from '@/components/table/tactile-button';
import { useVisit } from '@/hooks/use-visit';
import { signed } from '@/lib/game';
import { t, tc } from '@/lib/i18n';
import { asksForOtherGame, shownSplit, winRate } from '@/lib/profile';
import { home, profile } from '@/routes';
import { edit } from '@/routes/profile';
import type {
    Points,
    ProfileProps,
    Split,
    SplitStatistics,
} from '@/types/profile';

/** The owner's own profile, or the public profile of a player: all games together, or one of them. */
export default function Show({
    player,
    isOwner,
    isPublic,
    games,
    selected,
    statistics,
    points,
    details,
    detailsFailed,
}: ProfileProps) {
    const { url } = usePage();
    // Kept when the game changes, also when that game cannot show it.
    const [choice, setChoice] = useState<Split | null>(null);
    const split = shownSplit(statistics, choice);
    const shownSlug = selected?.slug ?? null;
    const lastShownSlug = useRef(shownSlug);
    const parts = selected === null ? {} : gameParts(selected.slug);
    const { Actions, Showpiece, Details } = parts ?? {};
    const partProps =
        details === null ? null : { details, split, player, isOwner };
    const isEmpty = games.length === 0;
    const isPreview = isOwner && !isPublic && !url.startsWith(profile.url());
    const splitPoints = points?.[split] ?? null;
    const visibilitySetting = `${edit.url()}#public-profile`;

    useEffect(() => {
        if (lastShownSlug.current !== shownSlug) {
            lastShownSlug.current = shownSlug;
            focusViewHeading();
        }
    }, [shownSlug]);

    const menu = games.length > 1 && (
        <GameMenu games={games} selected={selected} />
    );
    const splitChoice = (
        <SplitChoice
            statistics={statistics}
            split={split}
            onChange={setChoice}
        />
    );

    const play = <TactileButton href={home()}>{t('Play')}</TactileButton>;

    return (
        <>
            <Head
                title={[
                    selected?.name,
                    isOwner ? t('Your profile') : player.handle,
                ]
                    .filter(Boolean)
                    .join(' - ')}
            />
            <TableSheet className="flex flex-col gap-6 sm:gap-10">
                {isPreview && (
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-sheet bg-sheet-soft px-4 py-3 [--focus-gap:var(--color-sheet-soft)]">
                        <p className="flex min-w-0 flex-1 basis-60 items-center gap-3 text-body">
                            <Lock className="size-5 shrink-0" aria-hidden />
                            {t(
                                'Only you see this page. The profile is private.',
                            )}
                        </p>
                        <TactileButton variant="white" href={visibilitySetting}>
                            {t('Make public')}
                        </TactileButton>
                    </div>
                )}

                <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
                    <div className="flex min-w-0 flex-wrap items-center gap-4 max-sm:basis-full">
                        <PlayerAvatar
                            handle={player.handle}
                            avatar={player.avatar}
                            className="size-16 text-title sm:size-20"
                        />
                        {/* A name without room for 10rem beside the avatar goes below it. */}
                        <SheetHeading className="mb-0 max-w-max min-w-0 flex-1 basis-40 self-center text-title">
                            {player.handle}
                        </SheetHeading>
                    </div>
                    {isOwner && (
                        <Link
                            href={visibilitySetting}
                            className="inline-flex min-h-11 min-w-11 items-center gap-2 rounded-sheet text-small text-ink-soft underline-offset-4 hover:underline focus-visible:focus-table"
                        >
                            {isPublic ? (
                                <Globe className="size-4" aria-hidden />
                            ) : (
                                <Lock className="size-4" aria-hidden />
                            )}
                            {isPublic ? t('Public') : t('Private')}
                        </Link>
                    )}
                    <div className="ms-auto empty:hidden">
                        {isOwner &&
                        Actions !== undefined &&
                        partProps !== null ? (
                            <PartBoundary key={shownSlug} fallback={play}>
                                <Actions {...partProps} />
                            </PartBoundary>
                        ) : (
                            // An empty profile of one's own has its button in the text below.
                            !(isOwner && isEmpty) && play
                        )}
                    </div>
                </div>

                {!isEmpty && asksForOtherGame(url, shownSlug) && (
                    <p className="text-body">
                        {t('That game is not shown on this profile.')}
                    </p>
                )}

                {isEmpty ? (
                    <Empty handle={player.handle} isOwner={isOwner} />
                ) : selected === null ? (
                    <>
                        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-4">
                            {menu}
                            {splitChoice}
                        </div>
                        <KeyNumbers
                            statistics={statistics[split]}
                            points={null}
                        />
                        <GamesTable games={games} split={split} />
                    </>
                ) : (
                    <>
                        {menu && <div>{menu}</div>}
                        <div className="flex items-center gap-4">
                            <GameLid
                                slug={selected.slug}
                                name={selected.name}
                                className="size-16 text-title"
                            />
                            <ViewHeading>{selected.name}</ViewHeading>
                        </div>
                        {Showpiece !== undefined && partProps !== null && (
                            <PartBoundary
                                key={'showpiece-' + selected.slug}
                                fallback={null}
                            >
                                <Showpiece {...partProps} />
                            </PartBoundary>
                        )}
                        {splitChoice}
                        <div className="flex flex-col gap-4">
                            <KeyNumbers
                                statistics={statistics[split]}
                                points={splitPoints}
                            />
                            <LeftEarly
                                count={statistics[split].leftEarly}
                                handle={player.handle}
                                isOwner={isOwner}
                            />
                        </div>
                        {splitPoints !== null && (
                            <ProfilePart title={t('Points over time')}>
                                <PointsChart recent={splitPoints.recent} />
                            </ProfilePart>
                        )}
                        {Details !== undefined && partProps !== null && (
                            <PartBoundary
                                key={'details-' + selected.slug}
                                fallback={<PartFailed />}
                            >
                                <Details {...partProps} />
                            </PartBoundary>
                        )}
                        {parts === null && partProps !== null && <PartFailed />}
                        {detailsFailed && <DetailsFailed />}
                    </>
                )}
            </TableSheet>
        </>
    );
}

function Empty({ handle, isOwner }: { handle: string; isOwner: boolean }) {
    if (!isOwner) {
        return (
            <p className="text-body">
                {t(':name has not played a game yet.', { name: handle })}
            </p>
        );
    }

    return (
        <div className="flex flex-col items-start gap-4">
            <p className="text-body">
                {t(
                    'No finished games yet. Your wins and results are kept here.',
                )}
            </p>
            <TactileButton href={home()}>
                {t('Play your first game')}
            </TactileButton>
        </div>
    );
}

function KeyNumbers({
    statistics,
    points,
}: {
    statistics: SplitStatistics;
    /** Null leaves out the points. */
    points: Points | null;
}) {
    return (
        <dl className="grid grid-cols-2 gap-x-6 gap-y-4 max-[20rem]:grid-cols-1 sm:flex sm:flex-wrap sm:gap-x-12">
            <KeyNumber label={t('Games')}>{statistics.games}</KeyNumber>
            <KeyNumber label={t('Wins')}>{statistics.wins}</KeyNumber>
            <KeyNumber label={t('Win rate')}>{winRate(statistics)}</KeyNumber>
            <KeyNumber label={t('Wins in a row')}>
                {statistics.streak}
            </KeyNumber>
            {points !== null && (
                <>
                    <KeyNumber label={t('Total points')}>
                        {signed(points.total)}
                    </KeyNumber>
                    <KeyNumber label={t('Best score')}>
                        <span className="-my-1 inline-block rounded-sheet border border-key bg-brass px-2 py-1 text-key">
                            {signed(points.best)}
                        </span>
                    </KeyNumber>
                </>
            )}
        </dl>
    );
}

function LeftEarly({
    count,
    handle,
    isOwner,
}: {
    count: number;
    handle: string;
    isOwner: boolean;
}) {
    if (count === 0) {
        return null;
    }

    return (
        <p className="text-small text-ink-soft">
            {isOwner
                ? tc(
                      ':count game you left counts as played, not as a win.|:count games you left count as played, not as wins.',
                      count,
                  )
                : tc(
                      ':count game :name left counts as played, not as a win.|:count games :name left count as played, not as wins.',
                      count,
                      { name: handle },
                  )}
        </p>
    );
}

/** The game could not give its own statistics. The rest of the page stands. */
function DetailsFailed() {
    const { url } = usePage();
    const { visit, pending, error } = useVisit();

    return (
        <div className="flex flex-col items-start gap-3">
            <p className="text-body">{t('Statistics could not be loaded')}</p>
            {error !== null && (
                <VisitErrorBanner
                    error={error}
                    texts={{
                        offline: t('No connection. Try again.'),
                        server: t('Something went wrong. Try again.'),
                    }}
                />
            )}
            <TactileButton
                variant="white"
                isBusy={pending !== null}
                onClick={() =>
                    visit(
                        'retry',
                        { url, method: 'get' },
                        {
                            preserveScroll: true,
                            onSuccess: ({ props }) => {
                                // The button is gone, and must not take the focus with it.
                                if (props.detailsFailed !== true) {
                                    focusViewHeading();
                                }
                            },
                        },
                    )
                }
            >
                {t('Try again')}
            </TactileButton>
        </div>
    );
}

/** The game's part of the page could not be fetched, or crashed. Only a full load can bring it back. */
function PartFailed() {
    return (
        <div className="flex flex-col items-start gap-3">
            <p className="text-body">{t('Statistics could not be loaded')}</p>
            <TactileButton
                variant="white"
                onClick={() => window.location.reload()}
            >
                {t('Try again')}
            </TactileButton>
        </div>
    );
}
