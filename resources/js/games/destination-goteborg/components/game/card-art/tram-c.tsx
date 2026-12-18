import { Body, Lines, Wash, Wheels, Windows } from './parts';
import type { ArtProps } from './parts';

/** Two high-floor end cars around a lower middle section, with a flat upright front and the pantograph behind the cab. */
export function TramC({ type }: ArtProps) {
    return (
        <>
            <Wash type={type} />
            <Lines d="M34 23L27 15L34 8L41 15ZM27 7H41" width={1.5} />
            <Body type={type} d="M8 19H20V23H8Z" />
            <Body type={type} d="M6 27Q6 23 10 23H46V56H6Z" />
            <Body type={type} d="M48 26H74V58H48Z" />
            <Body type={type} d="M76 23H116V56H76Z" />
            <path d="M46 28H48V54H46ZM74 28H76V54H74Z" fill="currentColor" />
            <path d="M8 25H18V27.5H8Z" fill="currentColor" />
            <Windows d="M7.5 29H17V41H7.5Z" />
            <Windows d="M30 29H44V40H30ZM78 29H90V40H78ZM92 29H104V40H92ZM50 31H60V50H50ZM62 31H72V50H62Z" />
            <Windows d="M20 28H28V54H20ZM106 28H114V54H106Z" />
            <circle
                cx={10}
                cy={48}
                r={1.8}
                fill="white"
                stroke="currentColor"
            />
            <path d="M6 52H16V57.5H9Q6 57.5 6 55Z" fill="currentColor" />
            <Wheels xs={[22, 32, 92, 102]} />
        </>
    );
}
