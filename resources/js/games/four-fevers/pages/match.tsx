import { Head } from '@inertiajs/react';
import { useEffect, useEffectEvent, useState } from 'react';
import type { MouseEvent } from 'react';
import { cn } from '@/lib/utils';
import { StatusLine } from '../components/status-line';
import { Table } from '../components/table';
import { Tools } from '../components/tools';
import { useMapView } from '../components/use-map-view';
import { WorldMap } from '../components/world-map';
import { cityMarks, waysTo } from '../lib/choices';
import { NO_PAUSE, tableMoment } from '../lib/moment';
import type { Picked } from '../lib/moment';
import type { Table as TableProps } from '../types';

/** Everything that lies on the table. A press beside it lets go of what is picked. */
const OBJECTS = 'button, a, [data-board], [data-part]';

export default function ShowMatch(table: TableProps) {
    const { match, map, rules } = table;
    const own = match.seats[match.seat];
    const [picked, setPicked] = useState<Picked | null>(null);
    const view = useMapView(map, own.cityId);
    const { lamp } = tableMoment({
        match,
        events: match.events,
        picked,
        pause: NO_PAUSE,
        isSheetOpen: false,
        isMovePending: false,
        hasMessage: false,
        isTabHidden: false,
        ending: 'new',
    });

    function pickCity(cityId: string) {
        const isReachable = waysTo(match, cityId).length > 0;

        setPicked({ kind: 'city', cityId, pawn: null });
        view.show(cityId, isReachable ? own.cityId : null);
    }

    function pressMap(cityIds: string[]) {
        if (cityIds.length === 0) {
            setPicked(null);
        } else if (cityIds.length === 1) {
            pickCity(cityIds[0]);
        }
    }

    const handleEscape = useEffectEvent((event: KeyboardEvent) => {
        // A menu that closes has taken the key.
        if (event.key === 'Escape' && !event.defaultPrevented) {
            setPicked(null);
        }
    });

    // Nothing has the focus after a press on the bare table, so the page listens for it all.
    useEffect(() => {
        const listener = (event: KeyboardEvent) => handleEscape(event);

        document.addEventListener('keydown', listener);

        return () => document.removeEventListener('keydown', listener);
    }, []);

    function pressTable({ target, currentTarget }: MouseEvent<HTMLElement>) {
        // What lies above the table is not in it, though React tells of its presses too.
        if (
            target instanceof Element &&
            currentTarget.contains(target) &&
            target.closest(OBJECTS) === null
        ) {
            setPicked(null);
        }
    }

    return (
        <>
            <Head title="Four Fevers" />
            <Table
                lamp={lamp}
                onClick={pressTable}
                status={<StatusLine match={match} rules={rules} />}
                seats={<Flat />}
                board={
                    <WorldMap
                        table={table}
                        view={view}
                        marks={cityMarks(match)}
                        picked={
                            picked?.kind === 'city'
                                ? {
                                      cityId: picked.cityId,
                                      from:
                                          waysTo(match, picked.cityId).length >
                                          0
                                              ? own.cityId
                                              : null,
                                  }
                                : null
                        }
                        isShaded={lamp?.isDown ?? false}
                        onPress={pressMap}
                    />
                }
                world={
                    <>
                        <Flat
                            part="tracks"
                            className="hidden h-9 table-wide:block table-wide:min-[1435px]:hidden"
                        />
                        <Flat
                            part="fevers"
                            className="table-wide:my-2.5 table-wide:h-13 table-wide:min-[1435px]:my-0 table-wide:min-[1435px]:[grid-area:fevers]"
                        />
                        <Flat
                            part="decks"
                            className="hidden table-wide:block table-wide:h-14.5 table-wide:min-[1435px]:h-auto table-wide:min-[1435px]:[grid-area:decks]"
                        />
                    </>
                }
                turn={<Flat />}
                actions={<Flat className="h-75 min-[1435px]:h-[366px]" />}
                hand={
                    <div className="flex gap-3 table-wide:gap-4">
                        <Flat
                            part="role"
                            className="hidden h-31 w-28 table-tablet:block table-wide:block"
                        />
                        <Flat
                            part="cards"
                            className="h-25 flex-1 max-[340px]:h-51 table-side:mb-2 table-side:h-35 table-tablet:h-31 table-wide:h-31"
                        />
                    </div>
                }
                tools={
                    <Tools
                        isWholeMap={view.isWhole}
                        onToggleMap={view.toggle}
                        onOpenCities={() => {}}
                    />
                }
            />
        </>
    );
}

/** A part that is not on the table yet, at its size. */
function Flat({ part, className }: { part?: string; className?: string }) {
    return (
        <div
            data-part={part}
            className={cn('rounded-piece bg-sheet/60', className)}
        />
    );
}
