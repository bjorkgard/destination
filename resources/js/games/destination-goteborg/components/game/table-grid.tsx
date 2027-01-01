import type { ReactNode } from 'react';
import { TableSurface } from '@/components/table/table-surface';
import type { TableSurfaceProps } from '@/components/table/table-surface';
import { cn } from '@/lib/utils';

type TableGridProps = Omit<TableSurfaceProps, 'children' | 'material'> & {
    status: ReactNode;
    /** The menu button. It lies at the end of the status line, except on a phone on its side, where the seats lie between them. */
    menu: ReactNode;
    seats: ReactNode;
    /** The guide's card. The board gives it height, but for `board`, where it lies under the seats. */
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
    /** With large text in `wide` and `wide-low` the slip gets only the height of the piles, or the page would scroll. */
    isSlipTight?: boolean;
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
    isSlipTight = false,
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
                'table-column:grid-cols-[minmax(0,1fr)_296px] table-column:grid-rows-[minmax(64px,auto)_auto_1fr_132px] table-column:[grid-template-areas:"board_status"_"board_seats"_"board_piles"_"hand_hand"]',
                // The column grows with the text, as its limit does.
                'table-board:grid-cols-[minmax(0,1fr)_18.5rem]',
                guide
                    ? // The table is as high as the window then, so that the guide's text scrolls and not the page.
                      'table-board:h-dvh table-board:grid-rows-[minmax(64px,auto)_auto_minmax(0,auto)_1fr_132px] table-board:[grid-template-areas:"board_status"_"board_seats"_"board_guide"_"board_piles"_"hand_hand"]'
                    : 'table-board:grid-rows-[minmax(64px,auto)_auto_1fr_132px] table-board:[grid-template-areas:"board_status"_"board_seats"_"board_piles"_"hand_hand"]',
                // As high as the window here too, so that the slip scrolls and not the page.
                isSlipTight && 'table-wide:h-dvh',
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
            {/* Beside the cards on the board it is no box, and the guide and the board have places of their own. The guide is then the same element in every window. */}
            <div className="flex min-w-0 flex-col gap-[inherit] [grid-area:board] table-board:contents">
                {guide && (
                    <div className="grid shrink-0 table-board:min-h-0 table-board:[grid-area:guide]">
                        {guide}
                    </div>
                )}
                {/* Its content never decides its size. */}
                <div
                    data-board=""
                    data-lamp="board"
                    inert={inert}
                    className={cn(
                        'relative -mx-2 min-h-45 flex-1 contain-size table-side:mx-0 table-tablet:mx-0 table-wide:mx-0 table-board:[grid-area:board]',
                        // Or it would lie over the seats in the lowest windows.
                        isSlipTight && 'min-h-0',
                    )}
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
                        // The status line and the seats stay free over it, with a part of the guide's text.
                        // In px with the usual text, five seats. `column`: 376 = 24 margin + 64 status + 16 + 108 seats (two rows of 52, 4 apart) + 16, and under the slip 16 + 132 hand.
                        // `board`: 476 is the same with 208 of seats (three rows of 64, 8 apart). With the guide 532: a gap of 16 and 40 of the guide more.
                        // Only the totals follow from the parts, not how they are split into px and rem.
                        'table-column:max-h-[calc(100dvh-23.5rem)]',
                        guide
                            ? 'table-board:max-h-[calc(100dvh-268px-16.5rem)]'
                            : 'table-board:max-h-[calc(100dvh-324px-9.5rem)]',
                        hasTripRows
                            ? '[grid-area:board-start/1/piles-end/-1]'
                            : 'mb-2 [grid-area:board] table-side:mb-0',
                        // What gets the focus stays clear of the button at the bottom, and of the text where that stays beside it: 100 px with the usual text, 187 with 125% and 353 with 150%. The column of `board` grows with the text, so there it is always 7rem.
                        isSlipTight
                            ? 'min-h-0 *:scroll-pb-16 table-wide:max-h-full'
                            : hasTripRows &&
                                  'table-wide:*:scroll-pb-[max(7rem,32rem-400px)] table-board:*:scroll-pb-28 table-column:[@media(height<45rem)]:*:scroll-pb-16',
                    )}
                >
                    {slip}
                </div>
            )}
            {result && (
                // Its content never decides its size, so it scrolls inside. Beside it the message can be pressed.
                <div className="pointer-events-none z-2 -mx-2 flex min-h-45 items-center justify-center contain-size [grid-area:board-start/1/-1/-1] *:pointer-events-auto table-side:mx-0 table-tablet-low:mx-0 table-tablet-low:pb-6 table-tablet:mx-0 table-tablet:pb-6 table-wide:mx-0 table-wide:pb-6 table-board:[grid-area:1/1/-1/2] table-column:[grid-area:1/1/-1/2]">
                    {result}
                </div>
            )}
        </TableSurface>
    );
}
