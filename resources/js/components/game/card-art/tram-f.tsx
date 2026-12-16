import { Body, Highlight, Lines, Wash, Wheels, Windows } from './parts';
import type { ArtProps } from './parts';

/** The newest and longest: five sections, an upright front with a tall windscreen and a square roof cap. */
export function TramF({ type }: ArtProps) {
    return (
        <>
            <Wash type={type} />
            <Lines d="M76 20L90 12L80 5M74 5H86" width={1.5} />
            <Body type={type} d="M46 20H64V22H46ZM102 20H122V22H102Z" />
            <Body type={type} d="M14 22H156V58H9Q6 58 6 55V30Q6 22 14 22Z" />
            <Body type={type} d="M8 22V20Q8 17 12 17H40V22Z" />
            <Windows d="M8.5 25H26V46H7.5V28Q7.5 25 8.5 25Z" />
            <path d="M6 46H26V51H6Z" fill="currentColor" />
            <Highlight d="M8 48.5H16" />
            <Windows d="M29 27H38V47H29ZM58 27H66V47H58ZM70 27H82V47H70ZM84 27H96V47H84ZM116 27H124V47H116ZM128 27H153V47H128Z" />
            <Windows d="M44 27H56V57H44ZM102 27H114V57H102Z" />
            <Lines d="M50 27V57M108 27V57" width={1} />
            <Lines d="M40 22V58M68 22V58M98 22V58M126 22V58" width={2.5} />
            <Wheels xs={[16, 24, 79, 87, 140, 148]} r={2.5} />
        </>
    );
}
