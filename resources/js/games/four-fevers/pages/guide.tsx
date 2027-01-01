import { useState } from 'react';
import type { GuideScript } from '../lib/guide';
import type { Table } from '../types';
import { MatchTable } from './match';

/**
 * A new one each time, since the browser remembers the position of a match by its ID. The back button then brings back
 * the first board and not a later one. Not secret, and crypto.randomUUID() needs https.
 */
const newId = () => `guide-${Math.random()}`;

/** The page of a match, played from the positions that the server has played. It sends nothing. */
export default function Guide({
    guide,
    map,
    rules,
}: { guide: GuideScript } & Pick<Table, 'map' | 'rules'>) {
    const [{ id, isRestarted }, setRound] = useState(() => ({
        id: newId(),
        isRestarted: false,
    }));

    return (
        <MatchTable
            key={id}
            match={{ ...guide.start, id }}
            map={map}
            rules={rules}
            guide={{
                script: guide,
                isRestarted,
                onRestart: () => setRound({ id: newId(), isRestarted: true }),
            }}
        />
    );
}
