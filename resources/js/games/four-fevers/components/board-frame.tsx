import { useId } from 'react';
import { BOARD, edgeNames } from '../lib/map-view';
import { FEVERS } from '../types';
import type { WorldMap } from '../types';
import { FeverShape, feverColor } from './fever';

/** The line round the board lies this far inside its edge, with its corners cut. */
const INSET = 5;
const CUT = 24;

const LINE =
    'fill-none stroke-(--color-frame) contrast-more:stroke-[CanvasText] forced-colors:stroke-[CanvasText]';

/** It lies on the sea, so it keeps its colour as the title does. */
const TITLE_LINE = 'fill-none stroke-(--color-frame)';

const left = BOARD.left + INSET;
const right = BOARD.left + BOARD.width - INSET;
const bottom = BOARD.height - INSET;
const INSIDE = `M${left + CUT} ${INSET}H${right - CUT}L${right} ${INSET + CUT}V${bottom - CUT}L${right - CUT} ${bottom}H${left + CUT}L${left} ${bottom - CUT}V${INSET + CUT}Z`;
const OUTSIDE = `M${BOARD.left} 0H${BOARD.left + BOARD.width}V${BOARD.height}H${BOARD.left}Z`;

/** What is printed round the map and in its corner, in board units. The line opens for each route over the edge. */
export function BoardFrame({ map }: { map: WorldMap }) {
    const id = useId();
    const exits = edgeNames(map, {
        ...BOARD,
        left,
        width: right - left,
    });

    return (
        <>
            <defs>
                <mask id={`${id}exits`}>
                    <path d={OUTSIDE} fill="#fff" />
                    {exits.map(({ x, y }) => (
                        <circle key={`${x} ${y}`} cx={x} cy={y} r={11} />
                    ))}
                </mask>
                <linearGradient id={`${id}title`} x1={0} x2={0} y1={0} y2={1}>
                    <stop offset={0.4} stopColor="var(--color-on-board)" />
                    <stop offset={1} stopColor="var(--color-frame)" />
                </linearGradient>
                <filter id={`${id}glow`}>
                    <feGaussianBlur stdDeviation={2.4} />
                </filter>
                <filter
                    id={`${id}shade`}
                    x="-40%"
                    y="-80%"
                    width="180%"
                    height="260%"
                >
                    <feGaussianBlur stdDeviation={16} />
                </filter>
            </defs>
            <g className="contrast-more:hidden forced-colors:hidden">
                <path
                    d={`${INSIDE}${OUTSIDE}`}
                    fillRule="evenodd"
                    className="fill-(--color-print) opacity-70"
                />
                <g mask={`url(#${id}exits)`}>
                    <path
                        d={INSIDE}
                        strokeWidth={5}
                        filter={`url(#${id}glow)`}
                        className="fill-none stroke-(--color-fever-glass) opacity-35"
                    />
                </g>
                <ellipse
                    cx={222}
                    cy={54}
                    rx={118}
                    ry={42}
                    filter={`url(#${id}shade)`}
                    className="fill-(--color-print) opacity-60"
                />
            </g>
            {/* The person's own ground beside the line, which can be as dark as the sea. */}
            <path
                d={`${INSIDE}${OUTSIDE}`}
                fillRule="evenodd"
                className="hidden fill-[Canvas] forced-colors:inline"
            />
            <path
                d={INSIDE}
                strokeWidth={1.7}
                mask={`url(#${id}exits)`}
                className={LINE}
            />
            {[left + CUT, right - CUT].flatMap((x) =>
                [INSET, bottom].map((y) => (
                    <circle
                        key={`${x} ${y}`}
                        cx={x}
                        cy={y}
                        r={2.6}
                        strokeWidth={1.4}
                        className={`${LINE} fill-(--color-sea) forced-colors:fill-[Canvas]`}
                    />
                )),
            )}
            <text
                x={122}
                y={62}
                fontSize={42}
                fontWeight={700}
                letterSpacing={-1}
                strokeWidth={5}
                strokeLinejoin="round"
                fill={`url(#${id}title)`}
                className="stroke-(--color-print) [paint-order:stroke]"
            >
                Four Fevers
            </text>
            {FEVERS.map((fever, index) => (
                <FeverShape
                    key={fever}
                    fever={fever}
                    x={124 + 26 * index}
                    y={75}
                    width={17}
                    height={17}
                    className="size-auto"
                    style={{ color: feverColor(fever) }}
                />
            ))}
            <path d="M232 83.6H316" strokeWidth={1.4} className={TITLE_LINE} />
            <circle
                cx={318.6}
                cy={83.6}
                r={2.6}
                strokeWidth={1.4}
                className={TITLE_LINE}
            />
        </>
    );
}
