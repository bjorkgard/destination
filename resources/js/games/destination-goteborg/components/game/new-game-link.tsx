import { Link } from '@inertiajs/react';
import { newGameHref } from './table-menu';

/** To the start page for games with friends, or for games against bots. */
export function NewGameLink({
    isRoom = false,
    children,
}: {
    isRoom?: boolean;
    children: string;
}) {
    return (
        <Link
            href={newGameHref(isRoom)}
            className="inline-flex min-h-11 items-center rounded-sheet text-label text-link underline underline-offset-4 outline-none focus-visible:focus-table"
        >
            {children}
        </Link>
    );
}
