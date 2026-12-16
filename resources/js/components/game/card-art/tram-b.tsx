import { Body, Highlight, Lines, Wash, Wheels, Windows } from './parts';
import type { ArtProps } from './parts';

/** A boxy 1960s car with a raked flat front, a sign box on the roof, folding doors and a diamond pantograph. */
export function TramB({ type }: ArtProps) {
    return (
        <>
            <Wash type={type} />
            <Lines d="M50 24L43 16L50 9L57 16ZM43 8H57" width={1.5} />
            <Body type={type} d="M10 19.5H24V24H10Z" />
            <Body type={type} d="M9 24H96V56H6Z" />
            <path d="M6.5 52H96V57H6Z" fill="currentColor" />
            <Windows d="M10 28H19V42H8Z" />
            <Windows d="M34 29H43V41H34ZM45 29H54V41H45ZM70 29H79V41H70ZM81 29H90V41H81Z" />
            <Lines d="M22 28H31V52H22ZM58 28H67V52H58Z" width={1.5} />
            <Windows d="M23.5 30H26V50H23.5ZM27 30H29.5V50H27ZM59.5 30H62V50H59.5ZM63 30H65.5V50H63Z" />
            <Highlight d="M8 45.5H21M32 45.5H57M68 45.5H95" />
            <circle cx={9} cy={48} r={1.8} fill="white" stroke="currentColor" />
            <Lines d="M2 54.5H6" width={3} />
            <Wheels xs={[18, 28, 74, 84]} />
        </>
    );
}
