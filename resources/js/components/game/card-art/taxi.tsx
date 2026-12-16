import { typeColor } from '@/components/game/badges';
import type { VehicleType } from '@/types/game';
import { Body, Lines, Windows, washFilter } from './parts';

/** The route types that a taxi stands in for, one band each in the background. */
const BANDS: VehicleType[] = ['1', '2', '3', '4', '5', '8', 'ferry', 'bike'];

/** A plain estate car with a sign on the roof, without text or brand. */
export function Taxi() {
    return (
        <>
            {BANDS.map((type, index) => (
                <rect
                    key={type}
                    x={index * 20 - (index === 0 ? 8 : 0)}
                    y={-8}
                    width={20 + (index === 0 || index === 7 ? 8 : 0)}
                    height={96}
                    fill={typeColor(type)}
                    opacity={0.25}
                    filter={washFilter('taxi')}
                />
            ))}
            <Body type="taxi" d="M76 26H100V32H76Z" />
            <Lines d="M80 32V34M96 32V34" width={1.5} />
            <Body
                type="taxi"
                d="M8 56V48Q9 45 16 44L38 43L52 34H136Q141 34 143 39L150 47V55Q150 58 146 58H11Q8 58 8 56Z"
            />
            <Windows d="M43 43L54 36.5H85V43ZM89 36.5H116V43H89ZM120 36.5H136Q139 36.5 140 39L143 43H120Z" />
            <Lines d="M87 36V56M60 44V56M118 44V56" width={1} />
            <ellipse
                cx={12.5}
                cy={48}
                rx={3}
                ry={2}
                fill="var(--color-game-tint)"
                stroke="currentColor"
                strokeWidth={1}
            />
            <Lines d="M7 54H16M142 54H151" width={2.5} />
            <circle cx={34} cy={57} r={7} fill="currentColor" />
            <circle cx={124} cy={57} r={7} fill="currentColor" />
            <circle cx={34} cy={57} r={2.5} fill="white" />
            <circle cx={124} cy={57} r={2.5} fill="white" />
            <path d="M0 64.5H160" stroke="currentColor" strokeWidth={1.5} />
        </>
    );
}
