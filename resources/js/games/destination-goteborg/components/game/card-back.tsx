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

/** What the drawing shows on a card that stands. */
const STANDING = '0 0 50 70';

/** The back of a deck, with how many cards it has left. The name of the card says the same to screen readers. */
export function CardBack({
    kind,
    count,
    isShuffled = false,
    isCompact = false,
    isOnBoard = false,
}: {
    kind: 'cards' | 'trips';
    count: number;
    /** The count is of used cards, which are shuffled before the next draw. */
    isShuffled?: boolean;
    isCompact?: boolean;
    /** It lies on its side, and its name and number are printed beside it. */
    isOnBoard?: boolean;
}) {
    const isCards = kind === 'cards';
    const ground = isCards ? 'bg-game-rail' : 'bg-game-sepia';

    return (
        <span
            className={cn(
                'dark-board relative grid place-items-center',
                ground,
            )}
        >
            <svg
                viewBox={isOnBoard ? '0 0 70 50' : STANDING}
                preserveAspectRatio="xMidYMid slice"
                fill="none"
                className={cn(
                    'absolute inset-0 size-full',
                    isCards
                        ? 'stroke-board-line/60'
                        : // On the ground of the system white does not show.
                          'stroke-white/60 forced-colors:stroke-[CanvasText]',
                )}
            >
                <g
                    transform={
                        isOnBoard ? 'rotate(-90) translate(-50)' : undefined
                    }
                >
                    {isCards ? <Tracks /> : <Lines />}
                </g>
            </svg>
            {(!isOnBoard || isShuffled) && (
                <span
                    data-count=""
                    className={cn(
                        'relative flex flex-col items-center rounded-piece py-0.5 text-xs/4 font-medium text-white',
                        ground,
                        isCompact ? 'px-0.5' : 'border px-1',
                        isCards ? 'border-board-line' : 'border-white/60',
                    )}
                >
                    {!isOnBoard && (isCards ? t('Cards') : t('Trips'))}
                    <span
                        className={cn(
                            'flex items-center gap-0.5 text-base/5 font-semibold tabular-nums',
                            // Three digits and the shuffle sign are wider than a 44 px card.
                            isCompact && count > 99 && 'gap-0 text-sm/5',
                        )}
                    >
                        {isShuffled && <Shuffle className="size-3" />}
                        {!isOnBoard && count}
                    </span>
                </span>
            )}
        </span>
    );
}

/** Draws a copy of a back as on a card that stands, also when it lay on its side. */
export function drawUpright(back: Element): void {
    const drawing = back.querySelector('svg')!;

    drawing.setAttribute('viewBox', STANDING);
    drawing.firstElementChild!.removeAttribute('transform');
}

function Tracks(): ReactNode {
    return TRACKS.map((track) => (
        <g key={track}>
            {/* The sleepers, and over them the space between two rails. */}
            <path d={track} strokeWidth={8} strokeDasharray="1.2 3" />
            <path d={track} strokeWidth={5} />
            <path d={track} strokeWidth={3.4} className="stroke-game-rail" />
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
                    className="fill-game-sepia"
                />
            ))}
        </>
    );
}
