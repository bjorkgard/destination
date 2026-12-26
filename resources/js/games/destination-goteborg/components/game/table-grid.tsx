import type { ReactNode } from 'react';
import { TableSurface } from '@/components/table/table-surface';
import type { TableSurfaceProps } from '@/components/table/table-surface';
import { cn } from '@/lib/utils';

type TableGridProps = Omit<TableSurfaceProps, 'children' | 'material'> & {
    status: ReactNode;
    /** The menu button. It lies at the end of the status line, except on a phone on its side, where the seats lie between them. */
    menu: ReactNode;
    seats: ReactNode;
    /** The guide's card. The board gives it height. */
    guide?: ReactNode;
    board: ReactNode;
    piles: ReactNode;
    /** Offered trips as tickets. They lie over the piles. */
    offer?: ReactNode;
    tickets: ReactNode;
    hand: ReactNode;
    /** The slip, the message, or both as one paper. It lies over its neighbours. */
    slip?: ReactNode;
    /** The offered trips are rows on the slip, so it lies over the piles too. Only on phones and low tablets. */
    hasTripRows?: boolean;
    /** The result sheet. It lies in the centre, over all but the status line, the menu and the seats. */
    result?: ReactNode;
};

/**
 * The table of the match page: where each part lies, by sections 3 to 5 of the game's table-design.md. All places come
 * from media queries, so they are right in the first HTML. The order in the page is the one of the keyboard.
 */
export function TableGrid({
    status,
    menu,
    seats,
    guide,
    board,
    piles,
    offer,
    tickets,
    hand,
    slip,
    hasTripRows = false,
    result,
    className,
    ...props
}: TableGridProps) {
    // Nothing that the result covers may take the focus.
    const inert = result !== undefined || undefined;

    return (
        <TableSurface
            className={cn(
                // The hand reaches below the window, and must not make the page scroll.
                'grid min-h-dvh overflow-clip',
                'grid-cols-[minmax(0,1fr)] grid-rows-[minmax(44px,auto)_minmax(44px,auto)_1fr_minmax(44px,auto)_100px] gap-2 px-2 pt-2 [grid-template-areas:"status"_"seats"_"board"_"piles"_"hand"]',
                'table-tablet:grid-rows-[minmax(44px,auto)_minmax(64px,auto)_1fr_minmax(130px,auto)_132px] table-tablet:gap-4 table-tablet:px-6 table-tablet:pt-6',
                'table-wide:grid-cols-[minmax(0,1fr)_296px] table-wide:grid-rows-[minmax(64px,auto)_1fr_132px] table-wide:gap-4 table-wide:px-6 table-wide:pt-6 table-wide:[grid-template-areas:"seats_status"_"board_piles"_"hand_hand"] table-wide:min-[1435px]:grid-cols-[minmax(0,1fr)_414px]',
                // The seats reach over the edge between the board and the piles.
                'table-side:grid-cols-[minmax(0,1fr)_149px_192px_44px] table-side:grid-rows-[minmax(44px,auto)_auto_1fr] table-side:pb-2 table-side:[grid-template-areas:"status_seats_seats_menu"_"board_board_piles_piles"_"board_board_hand_hand"]',
                className,
            )}
            {...props}
        >
            <div className="grid [grid-area:status]">{status}</div>
            <div className="self-center justify-self-end [grid-area:status] table-side:[grid-area:menu]">
                {menu}
            </div>
            <div className="min-w-0 [grid-area:seats]">{seats}</div>
            <div className="flex min-w-0 flex-col gap-[inherit] [grid-area:board]">
                {guide}
                {/* Its content never decides its size. */}
                <div
                    data-board=""
                    data-lamp="board"
                    inert={inert}
                    className="relative -mx-2 min-h-45 flex-1 contain-size table-side:mx-0 table-tablet:mx-0 table-wide:mx-0"
                >
                    {board}
                </div>
            </div>
            <div inert={inert} className="min-w-0 [grid-area:piles]">
                {piles}
            </div>
            {offer && (
                <div className="z-1 min-w-0 self-start [grid-area:piles]">
                    {offer}
                </div>
            )}
            <div
                inert={inert}
                className="flex min-w-0 gap-2 [grid-area:hand] table-side:grid table-side:grid-cols-[repeat(5,44px)] table-side:grid-rows-[repeat(2,44px)] table-side:gap-1.5 table-side:self-end table-tablet:gap-4 table-wide:gap-4"
            >
                <div className="w-11 shrink-0 self-end table-side:z-1 table-side:[grid-area:1/1] table-tablet:w-28 table-tablet:self-center table-wide:w-57 table-wide:self-center">
                    {tickets}
                </div>
                {/* On a phone on its side the first of its ten places is the one of the tickets. */}
                <div className="min-w-0 flex-1 table-side:[grid-area:1/1/-1/-1]">
                    {hand}
                </div>
            </div>
            {slip && (
                <div
                    className={cn(
                        'z-1 flex min-w-0 flex-col self-end table-side:max-h-[calc(100dvh-170px)] table-side:self-start table-side:[grid-area:piles] table-tablet-low:w-110 table-tablet-low:justify-self-center table-tablet:mb-3 table-tablet:w-110 table-tablet:justify-self-center table-tablet:[grid-area:board] table-wide:mb-0 table-wide:max-h-[calc(100dvh-252px)] table-wide:[grid-area:piles]',
                        hasTripRows
                            ? '[grid-area:board-start/1/piles-end/-1]'
                            : 'mb-2 [grid-area:board] table-side:mb-0',
                    )}
                >
                    {slip}
                </div>
            )}
            {result && (
                // Its content never decides its size, so it scrolls inside. Beside it the message can be pressed.
                <div className="pointer-events-none z-2 -mx-2 flex min-h-45 items-center justify-center contain-size [grid-area:board-start/1/-1/-1] *:pointer-events-auto table-side:mx-0 table-tablet-low:mx-0 table-tablet-low:pb-6 table-tablet:mx-0 table-tablet:pb-6 table-wide:mx-0 table-wide:pb-6">
                    {result}
                </div>
            )}
        </TableSurface>
    );
}
