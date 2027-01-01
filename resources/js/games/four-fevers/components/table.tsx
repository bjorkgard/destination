import type { ReactNode } from 'react';
import { PaperPanel } from '@/components/table/paper-panel';
import { TableSurface } from '@/components/table/table-surface';
import type { TableSurfaceProps } from '@/components/table/table-surface';
import { cn } from '@/lib/utils';

type TableProps = Omit<TableSurfaceProps, 'children' | 'material'> & {
    status: ReactNode;
    seats: ReactNode;
    board: ReactNode;
    /** The numbers of the state of the world, where they do not lie on the board. In its close view they lie over its top edge. */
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
 * media queries, so they are right from the first picture. In the guide a strip lies above it, and --match-height is the
 * height that is left. The order in the page is the one of the keyboard.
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
        // Its variants are in rem, so that the layout for less room also comes with a larger text size.
        <div className="@container/table">
            <TableSurface
                className={cn(
                    'four-fevers match-table grid min-h-[max(var(--match-height,100dvh),40rem)] overflow-clip',
                    'grid-cols-[minmax(0,1fr)] grid-rows-[minmax(44px,auto)_minmax(44px,auto)_minmax(32px,auto)_minmax(14.75rem,1fr)_minmax(44px,auto)_minmax(44px,auto)_minmax(100px,auto)] gap-2 px-2 py-1 [grid-template-areas:"status"_"seats"_"world"_"board"_"tools"_"turn"_"hand"]',
                    // Text at 200% on a phone. The page scrolls.
                    '@max-[21.25rem]/table:min-h-[var(--match-height,100dvh)] @max-[21.25rem]/table:grid-rows-[minmax(68px,auto)_minmax(92px,auto)_minmax(112px,auto)_14.375rem_minmax(94px,auto)_minmax(124px,auto)_auto]',
                    (slip || result) &&
                        '@max-[21.25rem]/table:grid-rows-[minmax(68px,auto)_minmax(92px,auto)_minmax(112px,auto)_14.375rem_auto_minmax(94px,auto)_minmax(124px,auto)_auto] @max-[21.25rem]/table:[grid-template-areas:"status"_"seats"_"world"_"board"_"slip"_"tools"_"turn"_"hand"]',
                    'four-fevers-side:min-h-[var(--match-height,100dvh)] four-fevers-side:grid-cols-[182px_6px_minmax(0,1fr)_8px_144px_4px_96px] four-fevers-side:grid-rows-[minmax(44px,auto)_minmax(72px,auto)_minmax(60px,auto)_minmax(0,1fr)] four-fevers-side:gap-x-0 four-fevers-side:py-2 four-fevers-side:[grid-template-areas:"status_._seats_seats_seats_._tools"_"board_board_board_._world_world_world"_"board_board_board_._turn_turn_turn"_"board_board_board_._hand_hand_hand"] four-fevers-side:four-fevers-guide:py-1',
                    'four-fevers-tablet-low:min-h-[var(--match-height,100dvh)] four-fevers-tablet-low:grid-rows-[minmax(44px,auto)_minmax(44px,auto)_minmax(32px,auto)_minmax(calc(var(--match-height,100dvh)*0.45),1fr)_minmax(44px,auto)_minmax(44px,auto)_minmax(100px,auto)]',
                    'four-fevers-tablet:min-h-[var(--match-height,100dvh)] four-fevers-tablet:grid-cols-[minmax(0,372fr)_minmax(0,332fr)] four-fevers-tablet:grid-rows-[minmax(44px,auto)_minmax(64px,auto)_minmax(48px,auto)_minmax(0,1fr)_minmax(48px,auto)_minmax(124px,auto)] four-fevers-tablet:gap-x-4 four-fevers-tablet:gap-y-3 four-fevers-tablet:p-6 four-fevers-tablet:[grid-template-areas:"status_status"_"seats_seats"_"world_world"_"board_board"_"turn_tools"_"hand_hand"]',
                    'four-fevers-wide:min-h-[var(--match-height,100dvh)] four-fevers-wide:grid-cols-[minmax(0,1fr)_296px] four-fevers-wide:grid-rows-[minmax(64px,auto)_minmax(166px,auto)_minmax(104px,auto)_minmax(0,1fr)_minmax(70px,auto)_minmax(44px,auto)] four-fevers-wide:gap-x-4 four-fevers-wide:gap-y-2.5 four-fevers-wide:p-6 four-fevers-wide:[grid-template-areas:"seats_status"_"board_world"_"board_turn"_"board_actions"_"hand_actions"_"hand_tools"]',
                    // The seats give the board all the height over the hand. Where the window is wider than board and column, both stand in the middle.
                    'four-fevers-board:grid-cols-[minmax(0,1fr)_18.5rem] four-fevers-board:grid-rows-[minmax(64px,auto)_auto_minmax(96px,auto)_minmax(0,1fr)_minmax(64px,auto)_minmax(44px,auto)] four-fevers-board:gap-4 four-fevers-board:[grid-template-areas:"board_status"_"board_seats"_"board_turn"_"board_actions"_"hand_actions"_"hand_tools"] four-fevers-board:min-[1700px]:px-[clamp(1.5rem,50vw-var(--match-height,100dvh)*0.75-21px,9vw)]',
                    className,
                )}
                {...props}
            >
                <div className="grid min-w-0 [grid-area:status]">{status}</div>
                <div className="-mx-1 grid min-w-0 [grid-area:seats] four-fevers-side:mx-0 four-fevers-tablet:mx-0 four-fevers-wide:mx-0">
                    {seats}
                </div>
                {/* Its content never decides its size. The printed board has the shape 3:2 and stands to the left. */}
                <div className="@container-size -mx-2 [grid-area:board] four-fevers-side:mx-0 four-fevers-tablet-low:mx-0 four-fevers-tablet:mx-0 four-fevers-wide:mx-0 four-fevers-panels:my-1.5">
                    <div
                        data-board=""
                        className="relative h-full four-fevers-board:aspect-3/2 four-fevers-board:h-auto four-fevers-board:w-[min(100cqw,150cqh)]"
                    >
                        {board}
                    </div>
                </div>
                {world}
                <PaperPanel
                    className={cn(
                        'min-w-0 [grid-area:turn] four-fevers-wide:px-3 four-fevers-wide:py-2',
                        // With the list on it, it reaches over both places. --turn is the row of the turn in the grid above, so the turn keeps its place, and a row of the list gets 62 px at most, its gap included. Large text may take more.
                        '[--list:5] [--turn:104px] has-data-[row=role]:[--list:6] four-fevers-board:[--turn:96px]',
                        'four-fevers-list:has-data-rows:row-[turn-start/actions-end] four-fevers-list:has-data-rows:grid four-fevers-list:has-data-rows:max-h-[calc(var(--turn)+1px+0.125rem+var(--list)*3.875rem)] four-fevers-list:has-data-rows:min-h-min four-fevers-list:has-data-rows:grid-rows-[minmax(calc(var(--turn)-1rem-2px),auto)_1fr]',
                    )}
                >
                    {turn}
                    {!slip && (
                        // The words of the rows stand under those of the turn.
                        <div className="-mx-2.25 mt-1 -mb-1 hidden border-t border-line/40 pt-2 four-fevers-list:has-data-rows:grid">
                            {actions}
                        </div>
                    )}
                </PaperPanel>
                <div className="min-h-0 min-w-0 [grid-area:hand] four-fevers-side:-mb-2 four-fevers-side:self-end">
                    {hand}
                </div>
                {slip && (
                    // In a window lower than the page it follows the window, but never leaves the board.
                    <div className="sticky bottom-2 z-2 mb-2 flex min-w-0 flex-col self-end [grid-area:board] @max-[21.25rem]/table:static @max-[21.25rem]/table:mb-0 @max-[21.25rem]/table:[grid-area:slip] four-fevers-side:mx-2 four-fevers-tablet-low:w-110 four-fevers-tablet-low:justify-self-center four-fevers-tablet:w-110 four-fevers-tablet:justify-self-center four-fevers-wide:mb-0 four-fevers-wide:[grid-area:actions]">
                        {slip}
                    </div>
                )}
                {result && (
                    <div className="z-2 mx-2 flex max-w-110 min-w-0 self-center [grid-area:board] @max-[21.25rem]/table:mx-0 @max-[21.25rem]/table:[grid-area:slip] @min-[28.5rem]/table:w-110 @min-[28.5rem]/table:justify-self-center four-fevers-side:w-89">
                        {result}
                    </div>
                )}
                <div className="grid min-w-0 [grid-area:tools] four-fevers-side:contents four-fevers-tablet:self-center">
                    {tools}
                </div>
            </TableSurface>
        </div>
    );
}
