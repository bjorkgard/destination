import { readFileSync, readdirSync } from 'node:fs';
import type {
    EventData,
    EventType,
    Match,
    MatchEvent,
    Table,
    Why,
} from '../types';

const FOLDER = 'tests/Fixtures/Games/FourFevers/answers';

function read(name: string): unknown {
    return JSON.parse(readFileSync(`${FOLDER}/${name}.json`, 'utf8'));
}

const { rules, ...map } = read('page') as Table['rules'] &
    Table['map'] & { rules: Table['rules'] };

/** Every position that SavedAnswersTest.php has saved from the server. */
export const SAVED = readdirSync(FOLDER)
    .map((file) => file.replace('.json', ''))
    .filter((name) => name !== 'page');

/** A saved position, with other values where a test needs them. */
export function saved(name: string, changes: Partial<Match> = {}): Table {
    return { match: { ...(read(name) as Match), ...changes }, map, rules };
}

export function event<Type extends EventType>(
    type: Type,
    data: EventData[Type] & { why?: Why },
): MatchEvent {
    return { sequence: 1, type, data } as MatchEvent;
}
