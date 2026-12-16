import { Body, Highlight, Lines, Wash, Wheels, Windows } from './parts';
import type { ArtProps } from './parts';

/** A long low-floor tram of five short modules. Its long sloped nose is dark, with the cab window high in it and bulging forward low down. */
export function TramD({ type }: ArtProps) {
    return (
        <>
            <Wash type={type} />
            <Lines d="M66 20L80 13L70 6M64 6H76" width={1.5} />
            <Body type={type} d="M24 20H128V24H24Z" />
            <Body
                type={type}
                d="M28 24H136V58H8Q4 58 4 53Q3 44 9 36Q16 24.5 28 24Z"
            />
            <path
                d="M27 26.5V55H5Q4 44 10 36.5Q16.5 27 27 26.5Z"
                fill="currentColor"
            />
            <Windows d="M24.5 29.5V41H11.5Q14 35 17 32Q20 29.5 24.5 29.5Z" />
            <Windows d="M30 28H40V51H30ZM66 28H77V51H66ZM79 28H90V51H79ZM116 28H127V51H116ZM129 28H134V51H129Z" />
            <Windows d="M46 28H60V57H46ZM96 28H110V57H96Z" />
            <Lines d="M53 28V57M103 28V57" width={1} />
            <Lines d="M42 24V58M64 24V58M92 24V58M114 24V58" width={2.5} />
            <Highlight d="M7 50H13" />
            <Wheels xs={[22, 30, 74, 82, 120, 128]} r={2.5} />
        </>
    );
}
