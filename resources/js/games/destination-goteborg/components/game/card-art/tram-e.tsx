import { Body, Highlight, Lines, Wash, Wheels, Windows } from './parts';
import type { ArtProps } from './parts';

/** A modern three-section tram with a round, slightly pointed nose under a large roof cap, and wide plug doors. */
export function TramE({ type }: ArtProps) {
    return (
        <>
            <Wash type={type} />
            <Lines d="M72 20L86 12L76 5M70 5H82" width={1.5} />
            <Body type={type} d="M62 20H90V22H62ZM104 20H134V22H104Z" />
            <Body
                type={type}
                d="M30 22H146V58H12Q6 58 5 52Q4 44 8 36Q14 23 30 22Z"
            />
            <Body
                type={type}
                d="M11 30Q16 18 34 18H46Q48 18 48 22H22Q15 23 11 30Z"
            />
            <Windows d="M30 25V45H5.5Q5 38 9 32Q15 25 30 25Z" />
            <path d="M5 46H30V51H5.5Q4.8 48.5 5 46Z" fill="currentColor" />
            <Highlight d="M7 48.5H17" />
            <Windows d="M34 27H53V47H34ZM59 27H68V47H59ZM85 27H93V47H85ZM114 27H143V47H114Z" />
            <Windows d="M70 27H82V57H70ZM99 27H111V57H99Z" />
            <Lines d="M76 27V57M105 27V57" width={1} />
            <Lines d="M56 22V58M96 22V58" width={2.5} />
            <Wheels xs={[18, 26, 72, 80, 128, 136]} r={2.5} />
        </>
    );
}
