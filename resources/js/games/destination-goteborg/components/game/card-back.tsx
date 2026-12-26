import { Shuffle } from 'lucide-react';
import type { ReactNode } from 'react';
import { t } from '@/lib/i18n';
import { cn } from '@/lib/utils';

/** Straight tracks for the cards that build routes. */
const TRACKS = [-6, 14, 34, 54, 74].map((x) => `M${x} 78L${x + 30} -8`);

/** Lines that bend from stop to stop for the trips. */
const LINES = [
    'M-4 14H16L34 32H54',
    'M-4 56H14L28 42V-4',
    'M10 74V62L40 50H54',
];

const STOPS = [
    [16, 14],
    [34, 32],
    [14, 56],
    [28, 14],
    [40, 50],
];

/** The back of a deck, with how many cards it has left. The name of the card says the same to screen readers. */
export function CardBack({
    kind,
    count,
    isShuffled = false,
    isCompact = false,
}: {
    kind: 'cards' | 'trips';
    count: number;
    /** The count is of used cards, which are shuffled before the next draw. */
    isShuffled?: boolean;
    isCompact?: boolean;
}) {
    return (
        <span className="dark-board relative grid place-items-center bg-game-navy">
            <svg
                viewBox="0 0 50 70"
                preserveAspectRatio="xMidYMid slice"
                fill="none"
                className="absolute inset-0 size-full stroke-board-line/60"
            >
                {kind === 'cards' ? <Tracks /> : <Lines />}
            </svg>
            <span
                data-count=""
                className={cn(
                    'relative flex flex-col items-center rounded-piece bg-game-navy py-0.5 text-xs/4 font-medium text-white',
                    isCompact ? 'px-0.5' : 'border border-board-line px-1',
                )}
            >
                {kind === 'cards' ? t('Cards') : t('Trips')}
                <span
                    className={cn(
                        'flex items-center gap-0.5 text-base/5 font-semibold tabular-nums',
                        // Three digits and the shuffle sign are wider than a 44 px card.
                        isCompact && count > 99 && 'gap-0 text-sm/5',
                    )}
                >
                    {isShuffled && <Shuffle className="size-3" />}
                    {count}
                </span>
            </span>
        </span>
    );
}

function Tracks(): ReactNode {
    return TRACKS.map((track) => (
        <g key={track}>
            {/* The sleepers, and over them the space between two rails. */}
            <path d={track} strokeWidth={8} strokeDasharray="1.2 3" />
            <path d={track} strokeWidth={5} />
            <path d={track} strokeWidth={3.4} className="stroke-game-navy" />
            <path d={track} strokeWidth={3.4} strokeDasharray="1.2 3" />
        </g>
    ));
}

function Lines(): ReactNode {
    return (
        <>
            {LINES.map((line) => (
                <path
                    key={line}
                    d={line}
                    strokeWidth={2}
                    strokeLinejoin="round"
                />
            ))}
            {STOPS.map(([x, y]) => (
                <circle
                    key={`${x}-${y}`}
                    cx={x}
                    cy={y}
                    r={3}
                    strokeWidth={1.5}
                    className="fill-game-navy"
                />
            ))}
        </>
    );
}
