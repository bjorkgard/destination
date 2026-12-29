import { use } from 'react';
import { t } from '@/lib/i18n';
import { placeOf } from '../lib/choices';
import { tell } from '../lib/events';
import type { Table } from '../types';
import { IsLockedContext, MoveButton } from './slip-frame';
import type { Sender } from './slip-frame';

/** The actions that are taken this turn, in words, and the way back from the last one. Nothing without either. */
export function Taken({ table, sender }: { table: Table; sender: Sender }) {
    const { match } = table;
    const place = placeOf(match, 'take_back');
    const isLocked = use(IsLockedContext);

    return (
        (match.taken.length > 0 || place !== null) && (
            <div className="flex flex-wrap items-center gap-2">
                {match.taken.length > 0 && (
                    <ol className="grid min-w-40 flex-1 list-decimal gap-1 ps-6">
                        {tell(match.taken, table).map(({ sequence, text }) => (
                            <li key={sequence}>{text}</li>
                        ))}
                    </ol>
                )}
                {place !== null && !isLocked && (
                    <div className="ms-auto flex">
                        <MoveButton
                            variant="white"
                            place={place}
                            sender={sender}
                        >
                            {t('Take back')}
                        </MoveButton>
                    </div>
                )}
            </div>
        )
    );
}
