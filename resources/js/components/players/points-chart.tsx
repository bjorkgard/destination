import { useState } from 'react';
import { TactileButton } from '@/components/table/tactile-button';
import {
    Collapsible,
    CollapsibleContent,
    CollapsibleTrigger,
} from '@/components/ui/collapsible';
import { signed } from '@/lib/game';
import { chartPoints, placeLabel } from '@/lib/profile';
import type { RecentGame } from '@/types/profile';
import { t, tc } from '@/lib/i18n';

/**
 * The points of the latest games, oldest at the start. Positions are percent of the chart, so it fits any width without
 * measuring, and the dots stay round.
 */
export function PointsChart({ recent }: { recent: RecentGame[] }) {
    const [isOpen, setIsOpen] = useState(false);

    if (recent.length < 2) {
        return (
            <p>
                {recent.length === 1 &&
                    `${tc(':count point|:count points', recent[0].score)}. `}
                {t('Play more games to see a curve.')}
            </p>
        );
    }

    const { points, top, bottom, zero } = chartPoints(recent);
    const scores = recent.map(({ score }) => score);
    const summary = t(
        'Last :count games: lowest :lowest, highest :highest, latest :latest points.',
        {
            count: recent.length,
            lowest: signed(Math.min(...scores)),
            highest: signed(Math.max(...scores)),
            latest: signed(scores.at(-1)!),
        },
    );

    return (
        <>
            <div className="flex gap-2 text-small text-ink-soft tabular-nums">
                <div
                    aria-hidden
                    className="flex flex-col justify-between py-1 text-end"
                >
                    <span>{signed(top)}</span>
                    <span>{signed(bottom)}</span>
                </div>
                {/* The padding leaves room for the dots at the edges. */}
                <div className="min-w-0 flex-1 p-2">
                    <svg
                        role="img"
                        aria-label={summary}
                        className="h-40 w-full overflow-visible lg:h-50"
                    >
                        {zero !== null && (
                            <line
                                x1="0%"
                                x2="100%"
                                y1={`${zero}%`}
                                y2={`${zero}%`}
                                strokeDasharray="4 4"
                                className="stroke-line"
                            />
                        )}
                        {points.slice(1).map((point, index) => (
                            <line
                                key={index}
                                x1={`${points[index].x}%`}
                                y1={`${points[index].y}%`}
                                x2={`${point.x}%`}
                                y2={`${point.y}%`}
                                strokeWidth={2}
                                className="stroke-link"
                            />
                        ))}
                        {points.map((point, index) => (
                            <circle
                                key={index}
                                cx={`${point.x}%`}
                                cy={`${point.y}%`}
                                {...(point.leftEarly
                                    ? {
                                          r: 4,
                                          strokeWidth: 2,
                                          className:
                                              'fill-sheet stroke-ink-soft',
                                      }
                                    : point.isWin
                                      ? {
                                            r: 6,
                                            strokeWidth: 2,
                                            className:
                                                'fill-link stroke-success',
                                        }
                                      : { r: 4, className: 'fill-link' })}
                            />
                        ))}
                    </svg>
                </div>
            </div>
            <ul aria-hidden className="flex flex-wrap gap-x-4 text-small">
                <li className="flex items-center gap-2">
                    <svg viewBox="0 0 16 16" className="size-4">
                        <circle cx={8} cy={8} r={4} className="fill-link" />
                    </svg>
                    {t('Points')}
                </li>
                <li className="flex items-center gap-2">
                    <svg viewBox="0 0 16 16" className="size-4">
                        <circle
                            cx={8}
                            cy={8}
                            r={6}
                            strokeWidth={2}
                            className="fill-link stroke-success"
                        />
                    </svg>
                    {t('Win')}
                </li>
                <li className="flex items-center gap-2">
                    <svg viewBox="0 0 16 16" className="size-4">
                        <circle
                            cx={8}
                            cy={8}
                            r={4}
                            strokeWidth={2}
                            className="fill-sheet stroke-ink-soft"
                        />
                    </svg>
                    {t('Left')}
                </li>
            </ul>
            <p className="text-small">{summary}</p>
            <Collapsible open={isOpen} onOpenChange={setIsOpen}>
                <CollapsibleTrigger asChild>
                    <TactileButton variant="white" className="self-start">
                        {isOpen ? t('Hide table') : t('Show table')}
                    </TactileButton>
                </CollapsibleTrigger>
                <CollapsibleContent className="pt-2">
                    <table className="w-full text-small tabular-nums">
                        <caption className="sr-only">
                            {t('Points per game')}
                        </caption>
                        <thead>
                            <tr className="text-start text-ink-soft">
                                <th className="py-1 text-start font-medium">
                                    {t('Date')}
                                </th>
                                <th className="py-1 text-start font-medium">
                                    {t('Place')}
                                </th>
                                <th className="py-1 text-end font-medium">
                                    {t('Points')}
                                </th>
                            </tr>
                        </thead>
                        <tbody>
                            {recent.toReversed().map((game, index) => (
                                <tr
                                    key={index}
                                    className="border-t border-line"
                                >
                                    <td className="py-1">{game.date}</td>
                                    <td className="py-1">{placeLabel(game)}</td>
                                    <td className="py-1 text-end">
                                        {signed(game.score)}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </CollapsibleContent>
            </Collapsible>
        </>
    );
}
