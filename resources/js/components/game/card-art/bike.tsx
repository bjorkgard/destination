import { typeColor } from '@/components/game/badges';
import { Body, Lines, Wash } from './parts';

const FRAME = 'M46 29Q50 46 72 46L84 27M72 46H102L85 30M46 27L38 46';

/** An upright city bike with a step-through frame, mudguards and a front basket. */
export function Bike() {
    return (
        <>
            <Wash type="bike" />
            <circle
                cx={38}
                cy={46}
                r={16}
                fill="none"
                stroke="currentColor"
                strokeWidth={3}
            />
            <circle
                cx={102}
                cy={46}
                r={16}
                fill="none"
                stroke="currentColor"
                strokeWidth={3}
            />
            <circle cx={38} cy={46} r={2} fill="currentColor" />
            <circle cx={102} cy={46} r={2} fill="currentColor" />
            <Lines d="M21 42A18 18 0 0 1 50 32M87 34A18 18 0 0 1 119 44" />
            <Lines d={FRAME} width={6} />
            <path
                d={FRAME}
                fill="none"
                stroke={typeColor('bike')}
                strokeWidth={3}
            />
            <Lines d="M44 26L42 22H52" />
            <Lines d="M78 25H91" width={4} />
            <Lines d="M72 46L77 53M74 53H80" width={1.5} />
            <Body type="bike" d="M27 24H45L43 35H29Z" />
            <Lines d="M33 24V35M39 24V35M28 29.5H44" width={1} />
            <path d="M0 63H160" stroke="currentColor" strokeWidth={1.5} />
        </>
    );
}
