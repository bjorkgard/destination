import { typeColor } from '@/components/game/badges';
import { Body, Lines, Wash, Windows, washFilter } from './parts';

/** A low river ferry: a near-upright bow, one long passenger deck, a small wheelhouse forward of the middle and an open after deck. */
export function Ferry() {
    return (
        <>
            <Wash type="ferry" />
            <Lines d="M58 26V13M53 16.5H63" width={1.5} />
            <Body type="ferry" d="M44 26H72L74 40H42Z" />
            <Windows d="M46 29H70.5V35H45.5Z" />
            <Lines d="M126 33H150M130 33V40M138 33V40M146 33V40" width={1.5} />
            <Body type="ferry" d="M6 40H152Q150 52 144 60H10Z" />
            <Windows d="M14 43H122V50H14Z" />
            <Lines
                d="M32 43V50M50 43V50M68 43V50M86 43V50M104 43V50"
                width={1}
            />
            <Lines d="M8.5 52.5H148" width={1.5} />
            <path
                d="M-8 56H168V88H-8Z"
                fill={typeColor('ferry')}
                opacity={0.5}
                filter={washFilter('ferry')}
            />
            <Lines
                d="M0 60Q10 57 20 60T40 60M60 61Q70 58 80 61T100 61M118 60Q128 57 138 60T158 60"
                width={1.5}
            />
        </>
    );
}
