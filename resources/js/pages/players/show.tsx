import { Head, Link, usePage } from '@inertiajs/react';
import { Check, Globe, Lock } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { VisitErrorBanner } from '@/components/game/banner';
import { PlayerAvatar } from '@/components/players/avatar';
import { GameLid } from '@/components/players/game-lid';
import { GameMenu } from '@/components/players/game-menu';
import { gameParts } from '@/components/players/game-parts';
import { GamesTable } from '@/components/players/games-table';
import { PointsChart } from '@/components/players/points-chart';
import { ProfilePart } from '@/components/players/profile-part';
import {
    ViewHeading,
    focusViewHeading,
} from '@/components/players/view-heading';
import { SheetHeading, TableSheet } from '@/components/shell/table-sheet';
import { TactileButton } from '@/components/table/tactile-button';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { useVisit } from '@/hooks/use-visit';
import { signed } from '@/lib/game';
import { t, tc } from '@/lib/i18n';
import { asksForOtherGame, shownSplit, winRate } from '@/lib/profile';
import { dashboard, home } from '@/routes';
import { edit } from '@/routes/profile';
import type {
    Points,
    ProfileProps,
    Split,
    SplitStatistics,
} from '@/types/profile';

function splitName(split: Split): string {
    return split === 'people' ? t('With people') : t('Against bots');
}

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
    const { Actions, Showpiece, Details } =
        selected === null ? {} : gameParts(selected.slug);
    const partProps =
        details === null ? null : { details, split, player, isOwner };
    const isEmpty = games.length === 0;
    const isPreview = isOwner && !isPublic && !url.startsWith(dashboard.url());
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
                            className="size-16 bg-card-stock text-title text-key ring-1 ring-line sm:size-20"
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
                            <Actions {...partProps} />
                        ) : (
                            // An empty profile of one's own has its button in the text below.
                            !(isOwner && isEmpty) && (
                                <TactileButton href={home()}>
                                    {t('Play')}
                                </TactileButton>
                            )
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
                            <Showpiece {...partProps} />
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
                            <Details {...partProps} />
                        )}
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

function SplitChoice({
    statistics,
    split,
    onChange,
}: {
    statistics: Record<Split, SplitStatistics>;
    split: Split;
    onChange: (split: Split) => void;
}) {
    const splits = ['people', 'bots'] as const;

    if (splits.some((each) => statistics[each].games === 0)) {
        return (
            <p className="text-body">
                {split === 'bots'
                    ? t('All games were against bots.')
                    : t('All games were with people.')}
            </p>
        );
    }

    return (
        <ToggleGroup
            type="single"
            variant="outline"
            aria-label={t('Show statistics for')}
            value={split}
            onValueChange={(next) => {
                if (next !== '') {
                    onChange(next as Split);
                }
            }}
            className="w-full items-stretch shadow-none! max-[20rem]:flex-col sm:w-fit"
        >
            {splits.map((each) => (
                <ToggleGroupItem
                    key={each}
                    value={each}
                    className="h-auto min-h-12 flex-1 border-line px-3 py-2 text-label whitespace-normal text-ink first:rounded-l-enamel last:rounded-r-enamel hover:text-ink data-[state=on]:bg-enamel-white data-[state=on]:text-key data-[state=on]:inset-ring-2 data-[state=on]:inset-ring-key max-[20rem]:rounded-enamel! max-[20rem]:border-l! sm:flex-none sm:px-4"
                >
                    {each === split && (
                        <Check className="max-[20rem]:hidden" aria-hidden />
                    )}
                    {splitName(each)}
                    {`\u00a0·\u00a0${statistics[each].games}`}
                </ToggleGroupItem>
            ))}
        </ToggleGroup>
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

function KeyNumber({
    label,
    children,
}: {
    label: string;
    children: ReactNode;
}) {
    return (
        <div className="flex flex-col-reverse justify-end gap-2">
            <dt className="text-small text-ink-soft">{label}</dt>
            <dd className="text-title tabular-nums">{children}</dd>
        </div>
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
