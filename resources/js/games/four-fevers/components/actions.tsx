import { Ban } from 'lucide-react';
import { MARK } from '@/components/table/marks';
import { t } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { rows } from '../lib/choices';
import type { Row, RowName } from '../lib/choices';
import type { Picked } from '../lib/moment';
import type { Table } from '../types';
import { useArrowKeys } from './use-arrow-keys';

/** All that can be done now, always in the same order. A row that cannot be used stays, and says why. */
export function Actions({
    table,
    picked,
    onPick,
}: {
    table: Table;
    picked: Picked | null;
    onPick: (name: RowName) => void;
}) {
    const list = rows(table);

    return list.length === 0 ? null : (
        <ActionRows list={list} picked={picked} onPick={onPick} />
    );
}

export function ActionRows({
    list,
    picked,
    isSlip = false,
    onPick,
}: {
    list: Row[];
    picked: Picked | null;
    /** On the slip they lie in two columns. */
    isSlip?: boolean;
    onPick: (name: RowName) => void;
}) {
    const keys = useArrowKeys<HTMLElement>();

    return (
        <section
            // The title of the slip says it there.
            aria-label={isSlip ? undefined : t('What you can do now')}
            {...keys}
            data-rows=""
            // As high as there is room for, up to 56 px each.
            className={cn(
                'grid',
                isSlip
                    ? 'grid-cols-2 gap-1 @max-[21.25rem]/table:grid-cols-1'
                    : 'auto-rows-[minmax(44px,1fr)] gap-1.5',
            )}
            style={
                isSlip
                    ? undefined
                    : { maxHeight: `${list.length * 3.875 - 0.375}rem` }
            }
        >
            {list.map(({ name, title, text, isUsable }) => {
                const isPicked = picked?.kind === name;

                return (
                    <button
                        key={name}
                        type="button"
                        data-row={name}
                        aria-disabled={!isUsable || undefined}
                        aria-pressed={isPicked}
                        onClick={isUsable ? () => onPick(name) : undefined}
                        className={cn(
                            'grid content-center rounded-enamel border text-start outline-none focus-visible:focus-table',
                            isUsable
                                ? 'cursor-pointer border-key bg-enamel-white text-key shadow-rest hover:bg-white active:translate-y-px active:shadow-none'
                                : 'cursor-not-allowed border-dashed border-ink-soft bg-sheet-soft text-ink-soft',
                            isSlip
                                ? 'min-h-11 px-1.5 @max-[21.25rem]/table:py-1'
                                : 'px-2.5',
                            isPicked && ['outline-solid', MARK],
                        )}
                    >
                        <span
                            className={cn(
                                'flex items-center gap-1 font-semibold',
                                isSlip ? 'text-small/4' : 'text-label/5',
                            )}
                        >
                            {!isUsable && (
                                <Ban
                                    className="size-3.5 shrink-0"
                                    strokeWidth={2.5}
                                    aria-hidden
                                />
                            )}
                            {title}
                        </span>
                        {text !== null && (
                            <span
                                className={
                                    isSlip
                                        ? 'text-small/3.75'
                                        : 'text-small/4.5'
                                }
                            >
                                {text}
                            </span>
                        )}
                    </button>
                );
            })}
        </section>
    );
}
