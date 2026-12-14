import { Link } from '@inertiajs/react';
import { PlayerMarker } from '@/components/game/badges';
import { focusRing, rowClass } from '@/components/game/controls';
import { describeEvent, plural, scoreOf } from '@/lib/game';
import { cn } from '@/lib/utils';
import { create } from '@/routes/games';
import type { GameData, GameMap, Rules } from '@/types/game';

const LEVEL_NAMES = { easy: 'Easy', normal: 'Normal' };

/** From this many cars on, another player is close to ending the game. */
const FEW_CARS = 5;

/** Everyone in turn order, starting with the person. */
export function PlayerList({ game }: { game: GameData }) {
    const { seat: person, seats, turnOrder } = game.view;
    const start = turnOrder.indexOf(person);

    return (
        <ul>
            {[...turnOrder.slice(start), ...turnOrder.slice(0, start)].map(
                (seat) => {
                    const { name, botLevel } = game.seats[seat];
                    const { carsLeft, cardCount, tripCount } = seats[seat];

                    return (
                        <li
                            key={seat}
                            className="flex min-h-11 items-center gap-3 py-1"
                        >
                            <PlayerMarker seat={seat} className="size-6" />
                            <div className="flex-1">
                                <p className="flex flex-wrap items-baseline gap-x-2">
                                    <span className="font-medium">{name}</span>
                                    {botLevel !== null && (
                                        <span className="text-sm text-game-muted">
                                            {LEVEL_NAMES[botLevel]}
                                        </span>
                                    )}
                                    <span className="ms-auto tabular-nums">
                                        {plural(scoreOf(game, seat), 'point')}
                                    </span>
                                </p>
                                <p className="text-sm text-game-muted tabular-nums">
                                    <span
                                        className={cn(
                                            seat !== person &&
                                                carsLeft <= FEW_CARS &&
                                                'font-semibold text-game-navy',
                                        )}
                                    >
                                        {plural(carsLeft, 'car')}
                                    </span>
                                    {` · ${plural(cardCount, 'card')} · ${plural(tripCount, 'trip')}`}
                                </p>
                            </div>
                        </li>
                    );
                },
            )}
        </ul>
    );
}

export function EventLog({
    game,
    map,
    rules,
    onSelectRoute,
}: {
    game: GameData;
    map: GameMap;
    rules: Rules;
    onSelectRoute: (routeId: string) => void;
}) {
    const listed = game.events.flatMap((event) => {
        const text = describeEvent(event, game, map, rules);

        return text === null ? [] : [{ event, text }];
    });

    return (
        <>
            {listed.length === 0 ? (
                <p>Nothing has happened yet.</p>
            ) : (
                <ol className="flex flex-col text-sm">
                    {listed.map(({ event, text }) => (
                        <li key={event.sequence}>
                            {event.type === 'route_claimed' ? (
                                <button
                                    type="button"
                                    onClick={() =>
                                        onSelectRoute(event.data.routeId)
                                    }
                                    className={cn(
                                        rowClass,
                                        'min-h-11 text-game-blue',
                                    )}
                                >
                                    {text}
                                </button>
                            ) : (
                                <p className="px-2.5 py-1.5">{text}</p>
                            )}
                        </li>
                    ))}
                </ol>
            )}
            <div className="border-t border-border pt-2 text-sm">
                <NewGameLink>New game</NewGameLink>
                <p className="text-game-muted">
                    This game stays at its current address.
                </p>
            </div>
        </>
    );
}

export function NewGameLink({
    id,
    children,
}: {
    id?: string;
    children: string;
}) {
    return (
        <Link
            id={id}
            href={create()}
            className={cn(
                'inline-flex min-h-11 items-center rounded-md text-base font-medium text-game-blue underline underline-offset-4',
                focusRing,
            )}
        >
            {children}
        </Link>
    );
}
