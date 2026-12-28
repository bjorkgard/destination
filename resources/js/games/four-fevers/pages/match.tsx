import { Link } from '@inertiajs/react';
import { CardPage } from '@/components/rooms/card-page';
import { t } from '@/lib/i18n';
import { lobby } from '@/routes';

/** What this page reads of the match. The server sends more, for the board. */
type Match = {
    status: 'playing' | 'finished';
    /** The own place in `seats`. */
    seat: number;
    seats: { name: string }[];
    activeSeat: number;
    cured: string[];
    outbreaks: number;
    playerDeckCount: number;
    /** Null unless the team lost. */
    loss: 'outbreaks' | 'pieces' | 'player-cards' | null;
};

export default function ShowMatch({
    match,
    totals,
}: {
    match: Match;
    totals: { cures: number; outbreaks: number };
}) {
    const isFinished = match.status === 'finished';

    return (
        <CardPage title="Four Fevers">
            <div className="flex flex-col gap-1">
                <h2 className="text-xl font-semibold">{headline(match)}</h2>
                <p>
                    {isFinished
                        ? reason(match)
                        : t('The board is not drawn yet.')}
                </p>
            </div>
            <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-2 tabular-nums [&>dd]:text-right">
                <dt>{t('Cures found')}</dt>
                <dd>
                    {t(':count of :total', {
                        count: match.cured.length,
                        total: totals.cures,
                    })}
                </dd>
                <dt>{t('Outbreaks')}</dt>
                <dd>
                    {t(':count of :total', {
                        count: match.outbreaks,
                        total: totals.outbreaks,
                    })}
                </dd>
                <dt>{t('Player cards left')}</dt>
                <dd>{match.playerDeckCount}</dd>
            </dl>
            <Link href={lobby()} className="self-start py-2 underline">
                {t('Back to the lobby')}
            </Link>
        </CardPage>
    );
}

function headline(match: Match): string {
    if (match.status === 'finished') {
        return match.loss === null ? t('The team won') : t('The team lost');
    }

    return match.activeSeat === match.seat
        ? t('Your turn')
        : t(":name's turn", { name: match.seats[match.activeSeat].name });
}

function reason({ loss }: Match): string {
    switch (loss) {
        case null:
            return t('All 4 cures are found.');
        case 'outbreaks':
            return t('There were 8 outbreaks.');
        case 'pieces':
            return t('A fever ran out of pieces.');
        case 'player-cards':
            return t('The player cards ran out.');
    }
}
