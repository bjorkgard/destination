import type { ReactNode } from 'react';
import { TableSurface } from '@/components/table/table-surface';
import type { TableSurfaceProps } from '@/components/table/table-surface';
import { cn } from '@/lib/utils';

type TableProps = Omit<TableSurfaceProps, 'children' | 'material'> & {
    status: ReactNode;
    seats: ReactNode;
    board: ReactNode;
    /** The state of the world. It takes its own places in the grid: from 1435 px the tracks lie on the board's edge. */
    world: ReactNode;
    turn: ReactNode;
    /** The list of what can be done. It lies here only in wide windows with room for it, and else opens as the slip. */
    actions: ReactNode;
    hand: ReactNode;
    /** What is being chosen. It lies over its neighbours, in the narrow layout under the board, and takes the place of the actions. */
    slip?: ReactNode;
    /** How the match went, on the middle of the board. In the narrow layout it lies where the slip does. */
    result?: ReactNode;
    /** On a phone on its side it takes places of its own in the grid: two of the buttons lie on the board. */
    tools: ReactNode;
};

/**
 * The table of the match: where each part lies, by sections 3 to 5 of the game's table-design.md. All places come from
 * media queries, so they are right from the first picture. The order in the page is the one of the keyboard.
 */
export function Table({
    status,
    seats,
    board,
    world,
    turn,
    actions,
    hand,
    slip,
    result,
    tools,
    className,
    ...props
}: TableProps) {
    return (
        <TableSurface
            className={cn(
                'four-fevers match-table grid min-h-[max(100dvh,640px)] overflow-clip',
                'grid-cols-[minmax(0,1fr)] grid-rows-[minmax(44px,auto)_minmax(44px,auto)_minmax(32px,auto)_minmax(236px,1fr)_minmax(44px,auto)_minmax(44px,auto)_minmax(100px,auto)] gap-2 px-2 py-1 [grid-template-areas:"status"_"seats"_"world"_"board"_"tools"_"turn"_"hand"]',
                // Text at 200% on a phone. The page scrolls.
                'max-[340px]:min-h-dvh max-[340px]:grid-rows-[minmax(68px,auto)_minmax(92px,auto)_minmax(112px,auto)_230px_minmax(94px,auto)_minmax(124px,auto)_auto]',
                (slip || result) &&
                    'max-[340px]:grid-rows-[minmax(68px,auto)_minmax(92px,auto)_minmax(112px,auto)_230px_auto_minmax(94px,auto)_minmax(124px,auto)_auto] max-[340px]:[grid-template-areas:"status"_"seats"_"world"_"board"_"slip"_"tools"_"turn"_"hand"]',
                'table-side:min-h-dvh table-side:grid-cols-[182px_6px_minmax(0,1fr)_8px_144px_4px_96px] table-side:grid-rows-[minmax(44px,auto)_minmax(72px,auto)_minmax(60px,auto)_minmax(0,1fr)] table-side:gap-x-0 table-side:py-2 table-side:[grid-template-areas:"status_._seats_seats_seats_._tools"_"board_board_board_._world_world_world"_"board_board_board_._turn_turn_turn"_"board_board_board_._hand_hand_hand"]',
                'table-tablet-low:min-h-dvh table-tablet-low:grid-rows-[minmax(44px,auto)_minmax(44px,auto)_minmax(32px,auto)_minmax(45dvh,1fr)_minmax(44px,auto)_minmax(44px,auto)_minmax(100px,auto)]',
                'table-tablet:min-h-dvh table-tablet:grid-cols-[minmax(0,372fr)_minmax(0,332fr)] table-tablet:grid-rows-[minmax(44px,auto)_minmax(64px,auto)_minmax(48px,auto)_minmax(0,1fr)_minmax(48px,auto)_minmax(124px,auto)] table-tablet:gap-x-4 table-tablet:gap-y-3 table-tablet:p-6 table-tablet:[grid-template-areas:"status_status"_"seats_seats"_"world_world"_"board_board"_"turn_tools"_"hand_hand"]',
                'table-wide:min-h-dvh table-wide:grid-cols-[minmax(0,1fr)_296px] table-wide:grid-rows-[minmax(64px,auto)_minmax(166px,auto)_minmax(104px,auto)_minmax(0,1fr)_minmax(70px,auto)_minmax(44px,auto)] table-wide:gap-x-4 table-wide:gap-y-2.5 table-wide:p-6 table-wide:[grid-template-areas:"seats_status"_"board_world"_"board_turn"_"board_actions"_"hand_actions"_"hand_tools"]',
                // The decks give way in the lowest windows, so that the page does not scroll.
                'table-wide:min-[1435px]:grid-cols-[minmax(0,1fr)_414px] table-wide:min-[1435px]:grid-rows-[minmax(64px,auto)_minmax(52px,auto)_minmax(min(104px,100dvh-464px),auto)_minmax(96px,auto)_minmax(0,1fr)_minmax(64px,auto)_minmax(44px,auto)] table-wide:min-[1435px]:gap-4 table-wide:min-[1435px]:[grid-template-areas:"seats_status"_"board_fevers"_"board_decks"_"board_turn"_"board_actions"_"hand_actions"_"hand_tools"]',
                className,
            )}
            {...props}
        >
            <div className="grid min-w-0 [grid-area:status]">{status}</div>
            <div className="-mx-1 grid min-w-0 [grid-area:seats] table-side:mx-0 table-tablet:mx-0 table-wide:mx-0">
                {seats}
            </div>
            {/* Its content never decides its size. */}
            <div
                data-board=""
                className="relative -mx-2 contain-size [grid-area:board] table-side:mx-0 table-tablet-low:mx-0 table-tablet:mx-0 table-wide:mx-0 table-wide:my-1.5 table-wide:min-[1435px]:my-0"
            >
                {board}
            </div>
            {world}
            <div className="grid min-w-0 [grid-area:turn]">{turn}</div>
            {!slip && (
                <div className="hidden min-w-0 [grid-area:actions] four-fevers-list:grid">
                    {actions}
                </div>
            )}
            <div className="min-h-0 min-w-0 [grid-area:hand] table-side:-mb-2 table-side:self-end">
                {hand}
            </div>
            {slip && (
                // In a window lower than the page it follows the window, but never leaves the board.
                <div className="sticky bottom-2 z-2 mb-2 flex min-w-0 flex-col self-end [grid-area:board] max-[340px]:static max-[340px]:mb-0 max-[340px]:[grid-area:slip] table-side:mx-2 table-tablet-low:w-110 table-tablet-low:justify-self-center table-tablet:w-110 table-tablet:justify-self-center table-wide:mb-0 table-wide:[grid-area:actions]">
                    {slip}
                </div>
            )}
            {result && (
                <div className="z-2 mx-2 flex max-w-110 min-w-0 self-center [grid-area:board] max-[340px]:mx-0 max-[340px]:[grid-area:slip] min-[456px]:w-110 min-[456px]:justify-self-center table-side:w-89">
                    {result}
                </div>
            )}
            <div className="grid min-w-0 [grid-area:tools] table-side:contents table-tablet:self-center">
                {tools}
            </div>
        </TableSurface>
    );
}
