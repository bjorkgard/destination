import type { GameData } from '@/types/game';

/** Every step of the guide; the last one is the end. */
export const GUIDE_STEPS = 9;

/** The step that shows the trip that was just completed. */
export const TRIP_DONE_STEP = 7;

/** Set in this browser once the guide has been offered, chosen or not, or a game started. */
const OFFERED_KEY = 'guide-offered';

/** The person's move for a step, by its position in the legal actions, and every position after it: the person's, then one per bot action. */
export type GuideMove = { action: number; positions: GameData[] };

/** What the server sends: the start, and the moves by the step that waits for them. */
export type GuideScript = {
    start: GameData;
    moves: Record<number, GuideMove>;
};

/** Where the guide is: the step, how many positions of the move that led to it are shown, and whether its hint is. */
export type Coach = { step: number; shown: number; hasHint: boolean };

export const COACH_START: Coach = { step: 1, shown: 0, hasHint: false };

/** What the pointer marks, in the order the person reaches it. */
export type PointerTarget =
    /** The button that opens the list of routes, the one that shows all in it, or the cross of what lies in the way. */
    | 'routes'
    | 'show-all'
    | 'close-sheet'
    | 'close-slip'
    | { trip: string }
    | { routeRow: string }
    | { action: number };

function arrivingMove(
    coach: Coach,
    script: GuideScript,
): GuideMove | undefined {
    return script.moves[coach.step - 1];
}

/** Whether positions of the bots are still to come before the step can be played. */
export function isBotsPlaying(coach: Coach, script: GuideScript): boolean {
    const move = arrivingMove(coach, script);

    return move !== undefined && coach.shown < move.positions.length;
}

export function nextBotPosition(
    coach: Coach,
    script: GuideScript,
): GameData | null {
    return isBotsPlaying(coach, script)
        ? arrivingMove(coach, script)!.positions[coach.shown]
        : null;
}

export function playBot(coach: Coach): Coach {
    return { ...coach, shown: coach.shown + 1 };
}

/** The position of the legal action that the step waits for, or null while it waits for none. */
export function expectedAction(
    coach: Coach,
    script: GuideScript,
): number | null {
    return isBotsPlaying(coach, script)
        ? null
        : (script.moves[coach.step]?.action ?? null);
}

/** The expected action goes on at once, with its first position shown; any other shows the hint. Nothing is sent. */
export function press(
    coach: Coach,
    script: GuideScript,
    action: number,
): Coach {
    const expected = expectedAction(coach, script);

    if (expected === null) {
        return coach;
    }

    return action === expected
        ? { step: coach.step + 1, shown: 1, hasHint: false }
        : { ...coach, hasHint: true };
}

/** After a step that only asks to read on. */
export function readOn(coach: Coach): Coach {
    return { step: coach.step + 1, shown: 0, hasHint: false };
}

/** The pointer moves along the path to the expected control: the cross of what lies in the way, then the trips or the route, then the button. */
export function pointerTargets(
    coach: Coach,
    script: GuideScript,
    position: GameData,
    ui: {
        sheet: string | null;
        /** Whether the list of routes, as it is filtered now, has this one. */
        isRouteListed: (routeId: string) => boolean;
        routeId: string | null;
        selectedTripIds: string[];
    },
): PointerTarget[] {
    const expected = expectedAction(coach, script);
    const action =
        expected === null ? undefined : position.legalActions[expected];

    if (expected === null || action === undefined) {
        return [];
    }

    if (action.kind === 'claim_route' && ui.sheet === 'routes') {
        return [
            ui.isRouteListed(action.routeId)
                ? { routeRow: action.routeId }
                : 'show-all',
        ];
    }

    if (ui.sheet !== null) {
        return ['close-sheet'];
    }

    if (action.kind === 'claim_route' && ui.routeId === null) {
        return ['routes'];
    }

    // Trips to keep win over a picked route, which then has no slip.
    if (
        action.kind !== 'keep_trips' &&
        ui.routeId !== null &&
        (action.kind !== 'claim_route' || ui.routeId !== action.routeId)
    ) {
        return ['close-slip'];
    }

    if (action.kind === 'keep_trips') {
        const wrong = position.view.offeredTrips.filter(
            (id) =>
                action.tripIds.includes(id) !== ui.selectedTripIds.includes(id),
        );

        if (wrong.length > 0) {
            return wrong.map((trip) => ({ trip }));
        }
    }

    return [{ action: expected }];
}

/** The page to go back to, from the "from" query of the guide's address. Only paths on this site count. */
export function returnPath(url: string, fallback: string): string {
    const origin =
        typeof window === 'undefined'
            ? 'http://localhost'
            : window.location.origin;
    const from = new URL(url, origin).searchParams.get('from');

    if (from === null || !/^(\/|https?:)/i.test(from)) {
        return fallback;
    }

    try {
        // The address parser drops tabs and line breaks and reads a backslash as a slash, so the check is on its result.
        const target = new URL(from, origin);

        return target.origin === origin
            ? `${target.pathname}${target.search}${target.hash}`
            : fallback;
    } catch {
        // It refuses an address such as "http://".
        return fallback;
    }
}

/** The browser's storage, or undefined where it is not there or refused. */
export function browserStorage(): Storage | undefined {
    try {
        return typeof window === 'undefined' ? undefined : window.localStorage;
    } catch {
        return undefined;
    }
}

/** A browser that cannot keep the flag counts as offered, so the offer does not come back on every page. */
export function isGuideOffered(storage: Storage | undefined): boolean {
    try {
        return storage === undefined || storage.getItem(OFFERED_KEY) !== null;
    } catch {
        return true;
    }
}

export function markGuideOffered(storage: Storage | undefined): void {
    try {
        storage?.setItem(OFFERED_KEY, '1');
    } catch {
        // Nothing to keep it in. It is offered again on the next page.
    }
}
