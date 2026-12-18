import { spelledCode } from '@/games/destination-goteborg/lib/room';

/** A code that is easy to read out and to select. Screen readers say each character. */
export function RoomCode({ code }: { code: string }) {
    return (
        <>
            <span aria-hidden className="tracking-widest tabular-nums">
                {code}
            </span>
            <span className="sr-only">{spelledCode(code)}</span>
        </>
    );
}
