import { PlayerMarker } from '@/components/game/badges';
import { Shade } from '@/components/game/board-shapes';
import { scoreOf } from '@/lib/game';
import type { GameData } from '@/types/game';
import { scoreMarkers, scoreSpaces } from '../../lib/score-edge';

/** A seat marker on the track, in pixels. */
const MARKER_SIZE = 20;

const SPACES = scoreSpaces();

/**
 * The score track, printed on the frame of the board and drawn in the units of the map. The seats say the same scores,
 * so it is hidden from screen readers. The markers are shaded one by one, since the numbers never are.
 */
export function ScoreEdge({
    game,
    scale,
    isShaded,
}: {
    game: GameData;
    scale: number;
    isShaded: boolean;
}) {
    const size = MARKER_SIZE / scale;
    const players = game.view.seats.map((_, seat) => ({
        seat,
        score: scoreOf(game, seat),
    }));

    return (
        <g aria-hidden className="pointer-events-none">
            <path
                d={SPACES.map(
                    ({ x, y, width, height }) =>
                        `M${x} ${y}h${width}v${height}h${-width}z`,
                ).join('')}
                className="fill-none stroke-board-line"
            />
            <g
                fontSize={16}
                fontWeight={600}
                textAnchor="middle"
                className="fill-on-board tabular-nums"
            >
                {SPACES.filter(({ space }) => space % 5 === 0).map(
                    ({ space, x, y, width, height }) => (
                        <text
                            key={space}
                            x={x + width / 2}
                            y={y + height / 2}
                            dy="0.35em"
                        >
                            {space}
                        </text>
                    ),
                )}
            </g>
            {scoreMarkers(players, scale).map(({ seat, x, y }) => {
                const box = {
                    x: x - size / 2,
                    y: y - size / 2,
                    width: size,
                    height: size,
                };

                return (
                    <g key={seat}>
                        <PlayerMarker seat={seat} {...box} />
                        <Shade isShaded={isShaded} {...box} rx={size / 2} />
                    </g>
                );
            })}
        </g>
    );
}
