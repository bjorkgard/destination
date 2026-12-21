import { useState } from 'react';
import { typeColor } from '@/components/game/badges';
import { cn } from '@/lib/utils';
import type { VehicleType } from '@/types/game';
import { PaperPanel } from './paper-panel';
import { PlayingCard } from './playing-card';
import { Back, Face, HAND } from './preview-scene';
import { TableSurface } from './table-surface';
import { TactileButton } from './tactile-button';

/** What is hard for the lamp: its target scrolls, stands in the second row, is moved by a new neighbour, or covers its own light. */
export function PreviewLampCases() {
    return (
        <>
            <HandCase name="Lamp on a hand that scrolls" />
            <HandCase name="Lamp on a hand that wraps" isWrapped />
            <AddedCardCase />
            <TopicCase />
        </>
    );
}

/** Pick a card, then scroll. The lamp stays on it. */
function HandCase({
    name,
    isWrapped = false,
}: {
    name: string;
    isWrapped?: boolean;
}) {
    const [picked, setPicked] = useState<VehicleType | null>(null);

    return (
        <TableSurface
            lamp={
                picked === null
                    ? { target: 'hand', pool: 'area', isDown: false }
                    : { target: picked, pool: 'object', isDown: true }
            }
            className="py-10 sm:px-6"
        >
            <TableSurface
                material="felt"
                className="mx-auto grid max-w-md gap-2 py-6 max-sm:rounded-none"
            >
                <h2 className="px-4 text-heading">{name}</h2>
                <ul
                    aria-label={name}
                    data-lamp="hand"
                    // The browser itself may leave a focused card half outside.
                    onFocus={({ target }) =>
                        target.scrollIntoView({
                            block: 'nearest',
                            inline: 'nearest',
                        })
                    }
                    className={cn(
                        // Room for a card that rises and for its ring, inside what scrolls.
                        'flex gap-3 px-4 pt-8 pb-4',
                        isWrapped
                            ? 'max-w-72 flex-wrap gap-y-8'
                            : 'scroll-px-4 overflow-x-auto',
                    )}
                >
                    {HAND.map(({ id, name, symbol, count }) => (
                        <li key={id} data-lamp={id} className="flex-none">
                            <PlayingCard
                                name={name}
                                symbol={symbol}
                                color={typeColor(id)}
                                face={<Face id={id} symbol={null} />}
                                count={count}
                                isCompact={isWrapped}
                                isSelected={picked === id}
                                isShaded={picked !== null}
                                isPlayable
                                onClick={() =>
                                    setPicked(picked === id ? null : id)
                                }
                            />
                        </li>
                    ))}
                </ul>
            </TableSurface>
        </TableSurface>
    );
}

/** The pile moves when a card is added, and the lamp goes with it. */
function AddedCardCase() {
    const [count, setCount] = useState(0);

    return (
        <TableSurface
            lamp={{ target: 'pile', pool: 'object', isDown: false }}
            className="py-10 sm:px-6"
        >
            <TableSurface
                material="felt"
                className="mx-auto grid max-w-md gap-6 px-4 py-6 max-sm:rounded-none"
            >
                <h2 className="text-heading">
                    Lamp on a pile, with a card added beside it
                </h2>
                <div className="flex justify-center gap-1.5">
                    {HAND.slice(0, count).map(({ id, name, symbol }) => (
                        <PlayingCard
                            key={id}
                            name={name}
                            symbol={symbol}
                            color={typeColor(id)}
                            face={<Face id={id} symbol={null} />}
                            isCompact
                        />
                    ))}
                    <div data-lamp="pile">
                        <PlayingCard isFaceDown back={<Back />} isCompact />
                    </div>
                </div>
                <div className="flex flex-wrap gap-3">
                    <TactileButton
                        isDisabled={count === 4}
                        onClick={() => setCount(count + 1)}
                    >
                        Add a card
                    </TactileButton>
                    <TactileButton
                        variant="white"
                        isDisabled={count === 0}
                        onClick={() => setCount(count - 1)}
                    >
                        Take one away
                    </TactileButton>
                </div>
            </TableSurface>
        </TableSurface>
    );
}

/** The sheet lies over the middle of the light, so the table must show around it. */
function TopicCase() {
    return (
        <TableSurface
            lamp={{ target: 'topic', pool: 'area', isDown: false }}
            className="px-6 py-10"
        >
            <PaperPanel
                data-lamp="topic"
                className="mx-auto grid max-w-md gap-2 p-5"
            >
                <h2 className="text-heading">PaperPanel, open topic</h2>
                <p className="text-body">
                    The lamp is on the table behind the sheet.
                </p>
            </PaperPanel>
        </TableSurface>
    );
}
