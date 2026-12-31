<?php

namespace App\Games\FourFevers\Bots;

use App\Games\FourFevers\Actions\Action;
use App\Games\FourFevers\Actions\Answer;
use App\Games\FourFevers\Actions\BuildStation;
use App\Games\FourFevers\Actions\Discard;
use App\Games\FourFevers\Actions\FindCure;
use App\Games\FourFevers\Actions\Move;
use App\Games\FourFevers\Actions\OrderForecast;
use App\Games\FourFevers\Actions\PlayEvent;
use App\Games\FourFevers\Actions\ShareKnowledge;
use App\Games\FourFevers\Actions\Treat;
use App\Games\FourFevers\Event;
use App\Games\FourFevers\Fever;
use App\Games\FourFevers\Map\CityMap;
use App\Games\FourFevers\Map\WorldMap;
use App\Games\FourFevers\MoveKind;
use App\Games\FourFevers\Movement;
use App\Games\FourFevers\Phase;
use App\Games\FourFevers\Roles;
use App\Games\FourFevers\Rules;
use App\Games\FourFevers\State\GameState;
use Closure;
use Random\Randomizer;

/**
 * Treats sick cities and finds a cure when it can, without a plan for the team. The first rule that fits decides,
 * and chance decides between equally good ones.
 *
 * It never pays for a flight, moves another pawn, uses the station flight or fetches an event.
 */
final readonly class EasyBot implements Bot
{
    /** Links to the nearest station that make a new one worth it. */
    private const int FAR_FROM_STATION = 3;

    private Roles $roles;

    public function __construct(#[WorldMap] private CityMap $map)
    {
        $this->roles = new Roles($map, new Movement($map));
    }

    public function choose(GameState $seen, int $seat, array $legalActions, Randomizer $random, array $refusingSeats = []): Action
    {
        $choices = match (true) {
            $seen->question !== null => array_values(array_filter($this->ofType($legalActions, Answer::class), fn (Answer $action) => $action->isYes)),
            $seen->forecastSeat !== null => $this->ordersWithFewestPiecesFirst($seen, $legalActions),
            $seen->seatOverHandLimit() !== null => $this->eventsAtPause($seen, $legalActions)
                ?: $this->airliftsToCure($seen, $seat, $legalActions)
                ?: $this->grants($seen, $seat, $legalActions)
                ?: $this->discards($seen, $seat, $legalActions),
            $seen->phase === Phase::Actions => $this->actionsOfTurn($seen, $seat, $legalActions),
            default => $this->eventsAtPause($seen, $legalActions),
        };

        // The last legal action is to pass or to go on.
        return $choices === [] ? array_last($legalActions) : $choices[$random->getInt(0, count($choices) - 1)];
    }

    /**
     * @param  list<Action>  $legalActions
     * @return list<Action>
     */
    private function actionsOfTurn(GameState $seen, int $seat, array $legalActions): array
    {
        $cures = $this->ofType($legalActions, FindCure::class);

        if ($cures !== []) {
            return $cures;
        }

        if ($this->isOnWayToCure($seen, $seat)) {
            return $this->treatments($seen, $seat, $legalActions, Rules::PIECES_PER_CITY)
                ?: $this->airliftsToCure($seen, $seat, $legalActions)
                ?: $this->highest($this->freeMoves($legalActions), fn (Move $action) => -$this->linksToStation($seen, $action->cityId));
        }

        return $this->treatments($seen, $seat, $legalActions, 2)
            ?: $this->shares($seen, $legalActions)
            ?: $this->stations($seen, $seat, $legalActions)
            ?: $this->treatments($seen, $seat, $legalActions, 1)
            ?: $this->movesToWorstOff($seen, $legalActions);
    }

    /**
     * @param  list<Action>  $legalActions
     * @return list<OrderForecast>
     */
    private function ordersWithFewestPiecesFirst(GameState $seen, array $legalActions): array
    {
        return array_values(array_filter($this->ofType($legalActions, OrderForecast::class), function (OrderForecast $action) use ($seen): bool {
            $pieces = array_map(fn (string $cityId) => $this->piecesIn($seen, $cityId), $action->cards);
            $sorted = $pieces;
            sort($sorted);

            return $pieces === $sorted;
        }));
    }

    /**
     * One event before the infection step, and one that fits at any pause. A quiet night that waits leaves nothing to prepare for.
     *
     * @param  list<Action>  $legalActions
     * @return list<PlayEvent>
     */
    private function eventsAtPause(GameState $seen, array $legalActions): array
    {
        $beforeSpread = $seen->phase === Phase::Spread && $seen->quietNights === 0
            ? $this->plays($legalActions, Event::OneQuietNight) ?: $this->plays($legalActions, Event::Forecast)
            : [];

        return $beforeSpread ?: $this->highest(
            $this->plays($legalActions, Event::ResilientPopulation),
            fn (PlayEvent $action) => $this->piecesIn($seen, (string) $action->cityId),
        );
    }

    /**
     * An event goes first, then a card of a cured fever, then one of the colour with the fewest cards.
     *
     * @param  list<Action>  $legalActions
     * @return list<Discard>
     */
    private function discards(GameState $seen, int $seat, array $legalActions): array
    {
        return $this->highest($this->ofType($legalActions, Discard::class), function (Discard $action) use ($seen, $seat): int {
            $fever = $this->feverOf($seen, $action->card);

            return match (true) {
                $fever === null => 2,
                $seen->isCured($fever) => 1,
                default => -$this->cardsOf($seen, $seat, $fever),
            };
        });
    }

    /**
     * @param  list<Action>  $legalActions
     * @return list<PlayEvent>
     */
    private function airliftsToCure(GameState $seen, int $seat, array $legalActions): array
    {
        return $this->isOnWayToCure($seen, $seat)
            ? array_values(array_filter(
                $this->plays($legalActions, Event::Airlift),
                fn (PlayEvent $action) => $action->pawn === null && in_array($action->cityId, $seen->stations, true),
            ))
            : [];
    }

    /**
     * @param  list<Action>  $legalActions
     * @return list<PlayEvent>
     */
    private function grants(GameState $seen, int $seat, array $legalActions): array
    {
        return $this->needsStation($seen, $seat)
            ? array_values(array_filter(
                $this->plays($legalActions, Event::GovernmentGrant),
                fn (PlayEvent $action) => $action->cityId === $seen->seats[$seat]->cityId,
            ))
            : [];
    }

    /**
     * @param  list<Action>  $legalActions
     * @return list<Action>
     */
    private function stations(GameState $seen, int $seat, array $legalActions): array
    {
        return $this->needsStation($seen, $seat)
            ? [...$this->ofType($legalActions, BuildStation::class), ...$this->grants($seen, $seat, $legalActions)]
            : [];
    }

    /**
     * @param  int  $least  The fewest pieces of one fever that are worth it. The fever with the most goes first.
     * @param  list<Action>  $legalActions
     * @return list<Treat>
     */
    private function treatments(GameState $seen, int $seat, array $legalActions, int $least): array
    {
        $pieces = $seen->pieces[$seen->seats[$seat]->cityId] ?? [];

        return $this->highest(
            array_values(array_filter($this->ofType($legalActions, Treat::class), fn (Treat $action) => $pieces[$action->fever->value] >= $least)),
            fn (Treat $action) => $pieces[$action->fever->value],
        );
    }

    /**
     * @param  list<Action>  $legalActions
     * @return list<ShareKnowledge>
     */
    private function shares(GameState $seen, array $legalActions): array
    {
        return array_values(array_filter($this->ofType($legalActions, ShareKnowledge::class), function (ShareKnowledge $action) use ($seen): bool {
            $fever = $this->feverOf($seen, $action->card);

            return $fever !== null
                && ! $seen->isCured($fever)
                && $this->cardsOf($seen, $action->receiver, $fever) + 1 > $this->cardsOf($seen, $action->giver, $fever)
                && count($seen->seats[$action->receiver]->cards) < Rules::HAND_LIMIT;
        }));
    }

    /**
     * Get the moves towards the city with the most pieces for each action that it takes to get there.
     *
     * @param  list<Action>  $legalActions
     * @return list<Move>
     */
    private function movesToWorstOff(GameState $seen, array $legalActions): array
    {
        if ($seen->pieces === []) {
            return [];
        }

        return $this->highest($this->freeMoves($legalActions), function (Move $action) use ($seen): int|float {
            $distances = $this->map->distancesFrom($action->cityId);

            return max(array_map(
                fn (string $cityId) => $this->piecesIn($seen, $cityId) / ($distances[$cityId] + 1),
                array_keys($seen->pieces),
            ));
        });
    }

    /**
     * Get the moves of the own pawn that cost no card.
     *
     * @param  list<Action>  $legalActions
     * @return list<Move>
     */
    private function freeMoves(array $legalActions): array
    {
        return array_values(array_filter(
            $this->ofType($legalActions, Move::class),
            fn (Move $action) => $action->pawn === null && in_array($action->kind, [MoveKind::DriveOrFerry, MoveKind::ShuttleFlight], true),
        ));
    }

    /**
     * Whether the seat has the cards for a cure and only needs a station.
     */
    private function isOnWayToCure(GameState $seen, int $seat): bool
    {
        return ! in_array($seen->seats[$seat]->cityId, $seen->stations, true)
            && array_any(Fever::cases(), fn (Fever $fever) => ! $seen->isCured($fever)
                && $this->cardsOf($seen, $seat, $fever) >= $this->roles->cardsForCure($seen, $seat));
    }

    private function needsStation(GameState $seen, int $seat): bool
    {
        return $seen->stationsLeft() > 0 && $this->linksToStation($seen, $seen->seats[$seat]->cityId) >= self::FAR_FROM_STATION;
    }

    private function linksToStation(GameState $seen, string $cityId): int
    {
        $distances = $this->map->distancesFrom($cityId);

        // There is always a station, and the first one gives min() an argument of its own.
        return min($distances[$seen->stations[0]], ...array_map(fn (string $station) => $distances[$station], $seen->stations));
    }

    /**
     * Get the number of pieces of all fevers in the city.
     */
    private function piecesIn(GameState $seen, string $cityId): int
    {
        return array_sum($seen->pieces[$cityId] ?? []);
    }

    /**
     * Get the number of city cards in the hand with the colour of the fever.
     */
    private function cardsOf(GameState $seen, int $seat, Fever $fever): int
    {
        return count(array_filter($seen->seats[$seat]->cards, fn (string $card) => $this->feverOf($seen, $card) === $fever));
    }

    /**
     * Get the fever with the colour of the card, or null for an event.
     */
    private function feverOf(GameState $seen, string $card): ?Fever
    {
        return isset($this->map->cities[$card]) ? $seen->fevers[$this->map->city($card)->region->value] : null;
    }

    /**
     * @param  list<Action>  $legalActions
     * @return list<PlayEvent>
     */
    private function plays(array $legalActions, Event $event): array
    {
        return array_values(array_filter($this->ofType($legalActions, PlayEvent::class), fn (PlayEvent $action) => $action->event === $event));
    }

    /**
     * @template T of Action
     *
     * @param  list<Action>  $actions
     * @param  class-string<T>  $class
     * @return list<T>
     */
    private function ofType(array $actions, string $class): array
    {
        return array_values(array_filter($actions, fn (Action $action) => $action instanceof $class));
    }

    /**
     * Get the actions that share the highest score.
     *
     * @template T of Action
     *
     * @param  list<T>  $actions
     * @param  Closure(T): (int|float)  $score
     * @return list<T>
     */
    private function highest(array $actions, Closure $score): array
    {
        $scores = array_map($score, $actions);

        return $scores === [] ? [] : array_values(array_intersect_key($actions, array_flip(array_keys($scores, max($scores), true))));
    }
}
