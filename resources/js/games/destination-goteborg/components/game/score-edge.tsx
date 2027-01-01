import { PlayerMarker } from '@/components/game/badges';
import { scoreOf } from '@/lib/game';
import type { GameData } from '@/types/game';
import type { Edge } from '../../lib/board-view';
import { scoreMarkers, scoreSpaces } from '../../lib/score-edge';

/** A seat marker on the track, in pixels. */
const MARKER_SIZE = 20;

/**
 * The score track, printed on the frame of the board and drawn in the units of the map. The seats say the same scores,
 * so it is hidden from screen readers. It goes under the shade of the board, in which the numbers can still be read.
 */
export function ScoreEdge({
    game,
    scale,
    edge,
}: {
    game: GameData;
    scale: number;
    edge: Edge;
}) {
    const spaces = scoreSpaces(edge);
    const size = MARKER_SIZE / scale;
    const players = game.view.seats.map((_, seat) => ({
        seat,
        score: scoreOf(game, seat),
    }));

    return (
        <g aria-hidden className="pointer-events-none">
            <g className="fill-(--color-disc) stroke-(--color-name-edge)">
                {spaces.map(({ space, x, y, width, height }) => (
                    <circle
                        key={space}
                        cx={x + width / 2}
                        cy={y + height / 2}
                        r={12}
                    />
                ))}
            </g>
            <g
                fontSize={16}
                fontWeight={600}
                textAnchor="middle"
                className="fill-white tabular-nums"
            >
                {spaces.map(({ space, x, y, width, height }) => (
                    <text
                        key={space}
                        x={x + width / 2}
                        y={y + height / 2}
                        dy="0.35em"
                    >
                        {space}
                    </text>
                ))}
            </g>
            {scoreMarkers(players, scale, edge).map(({ seat, x, y }) => (
                <PlayerMarker
                    key={seat}
                    seat={seat}
                    x={x - size / 2}
                    y={y - size / 2}
                    width={size}
                    height={size}
                />
            ))}
        </g>
    );
}
