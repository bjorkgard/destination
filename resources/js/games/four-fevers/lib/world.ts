import { t } from '@/lib/i18n';
import type { Fever, Match, Rules } from '../types';
import { piecesLeft } from './facts';
import { feverName } from './names';

/** Which sheet a number or a place opens. */
export type WorldSheet =
    | 'tracks'
    | 'fevers'
    | 'player-cards'
    | 'infection-cards';

export type FeverState = 'spreading' | 'cured' | 'eradicated';

/** What the numbers are called for a screen reader, in the row and on the board. */
export function worldNames(match: Match, rules: Rules) {
    return {
        outbreaks: t('Outbreaks: :count of :total', {
            count: match.outbreaks,
            total: rules.outbreaks,
        }),
        rate: t('Infection rate: :count', { count: match.infectionRate }),
        playerCards: t('Player cards: :left left, :used used', {
            left: match.playerDeckCount,
            used: match.playerDiscard.length,
        }),
        infectionCards: t('Infection cards: :left left, :used used', {
            left: match.infectionDeckCount,
            used: match.infectionDiscard.length,
        }),
    };
}

/** How it goes for a fever. Few is one piece left. */
export function feverStatus(fever: Fever, match: Match, rules: Rules) {
    const total = rules.piecesPerFever;
    const left = piecesLeft(fever, match, rules);
    const state: FeverState = !match.cured.includes(fever)
        ? 'spreading'
        : left === total
          ? 'eradicated'
          : 'cured';

    return {
        state,
        left,
        total,
        isFew: state !== 'eradicated' && left === 1,
        name: feverLabel(feverName(fever), state, left, total),
    };
}

function feverLabel(
    fever: string,
    state: FeverState,
    count: number,
    total: number,
): string {
    switch (state) {
        case 'spreading':
            return t(':fever: :count left of :total, not cured', {
                fever,
                count,
                total,
            });
        case 'cured':
            return t(':fever: :count left of :total, cured', {
                fever,
                count,
                total,
            });
        case 'eradicated':
            return t(':fever: eradicated', { fever });
    }
}
