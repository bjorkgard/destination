import { Head } from '@inertiajs/react';
import { cn } from '@/lib/utils';
import { StatusLine } from '../components/status-line';
import { Table } from '../components/table';
import type { Table as TableProps } from '../types';

export default function ShowMatch({ match, rules }: TableProps) {
    return (
        <>
            <Head title="Four Fevers" />
            <Table
                status={<StatusLine match={match} rules={rules} />}
                seats={<Flat />}
                board={<Flat className="h-full" />}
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
                    <Flat className="h-full min-h-11 table-side:[grid-area:tools]" />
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
