import { Body, Highlight, Lines, Wash, Wheels, Windows } from './parts';
import type { ArtProps } from './parts';

/** An early-1900s tram: a short car with a raised roof strip, open end platforms, a trolley pole and one open truck. */
export function TramA({ type }: ArtProps) {
    return (
        <>
            <Wash type={type} />
            <Lines d="M50 22L24 7" />
            <Body type={type} d="M24 22H58V26H24Z" />
            <Body type={type} d="M8 30Q10 26 18 26H64Q72 26 74 30Z" />
            <Body type={type} d="M18 30H64V55H18Z" />
            <Body
                type={type}
                d="M18 42H10C7 45 7 52 10 55H18ZM64 42H72C75 45 75 52 72 55H64Z"
            />
            <Windows d="M9.5 31H17V40H9.5ZM65 31H72.5V40H65Z" />
            <Windows d="M21 42V34Q21 32 23 32H25Q27 32 27 34V42ZM29.5 42V34Q29.5 32 31.5 32H33.5Q35.5 32 35.5 34V42ZM38 42V34Q38 32 40 32H42Q44 32 44 34V42ZM46.5 42V34Q46.5 32 48.5 32H50.5Q52.5 32 52.5 34V42ZM55 42V34Q55 32 57 32H59Q61 32 61 34V42Z" />
            <Highlight d="M19 46H63" />
            <circle
                cx={10.5}
                cy={48.5}
                r={2}
                fill="white"
                stroke="currentColor"
            />
            <Lines d="M22 57.5H60" width={3} />
            <Lines d="M4 61H13" />
            <Wheels xs={[28, 54]} r={4} />
        </>
    );
}
