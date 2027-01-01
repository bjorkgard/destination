import { readFileSync } from 'node:fs';
import type { Match } from '../types';

/** From real matches, the ones where most other places would fail, and the two that the owner approved. */
export const POSITIONS = JSON.parse(
    readFileSync(
        'tests/Fixtures/Games/FourFevers/crowded-positions.json',
        'utf8',
    ),
) as (Pick<Match, 'pieces' | 'stations' | 'cured'> & { seats: string[] })[];
