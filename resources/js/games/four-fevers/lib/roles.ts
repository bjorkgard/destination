import { t } from '@/lib/i18n';
import type { Role } from '../types';

/** What an ability costs: an action of its own, another way to do an action that everyone has, or nothing at all. */
export type Ability = { kind: 'action' | 'change' | 'always'; text: string };

/** Section 11 of docs/rules.md in our own words. They speak of the role and not to "you", since anyone can read them. */
const ABILITIES: Record<Role, () => Ability[]> = {
    'contingency-planner': () => [
        {
            kind: 'action',
            text: t(
                'Fetch an event from the used cards and keep it on the role card. There is room for one, and it does not count in the hand.',
            ),
        },
        {
            kind: 'always',
            text: t('That event leaves the match when it is played.'),
        },
    ],
    dispatcher: () => [
        {
            kind: 'action',
            text: t(
                'Send any pawn to join another pawn in its city. If it belongs to someone else, they are asked first.',
            ),
        },
        {
            kind: 'action',
            text: t(
                "Move someone else's pawn in the usual ways, if they say yes. The Dispatcher pays with cards from their own hand. A charter flight costs the card of the city that the pawn leaves.",
            ),
        },
    ],
    medic: () => [
        {
            kind: 'change',
            text: t(
                'Treating takes away every piece of one fever in the city, also before it is cured.',
            ),
        },
        {
            kind: 'always',
            text: t(
                "Pieces of a cured fever vanish where the Medic is or arrives, on anyone's turn.",
            ),
        },
        {
            kind: 'always',
            text: t(
                "No piece of a cured fever comes to the Medic's city, so it cannot break out there.",
            ),
        },
    ],
    'operations-expert': () => [
        {
            kind: 'change',
            text: t('Building a station costs no card.'),
        },
        {
            kind: 'action',
            text: t(
                "Once a turn, from a city with a station: fly to any city for any one city card. The Dispatcher cannot do this with the Operations Expert's pawn.",
            ),
        },
    ],
    'quarantine-specialist': () => [
        {
            kind: 'always',
            text: t(
                'Protects the city where the pawn stands and every city linked to it. No pieces are placed there, and nothing breaks out. The first pieces of the match were still placed there.',
            ),
        },
    ],
    researcher: () => [
        {
            kind: 'change',
            text: t(
                'When cards are shared, the Researcher can give any city card, whichever city the two are in. It works on the turn of either. To the Researcher, only the card of that city can be given.',
            ),
        },
    ],
    scientist: () => [
        {
            kind: 'change',
            text: t('A cure costs 4 cards of its fever and not 5.'),
        },
    ],
};

export const ROLES = Object.keys(ABILITIES) as Role[];

export function abilitiesOf(role: Role): Ability[] {
    return ABILITIES[role]();
}
