<?php

namespace App\Games\FourFevers;

use App\Games\FourFevers\Actions\Action;
use App\Games\FourFevers\Actions\FetchEvent;
use App\Games\FourFevers\Actions\Move;
use App\Games\FourFevers\Map\CityMap;
use App\Games\FourFevers\State\GameState;
use App\Games\FourFevers\State\SeatState;

/**
 * Every ability of the seven roles (R11). The rest of the engine asks here and never names a role.
 */
final readonly class Roles
{
    private const int CARDS_FOR_CURE_OF_SCIENTIST = 4;

    public function __construct(
        private CityMap $map,
        private Movement $movement,
    ) {}

    /**
     * The actions that only the role of the seat has.
     *
     * @return list<Action>
     */
    public function legalActions(GameState $state, int $seat): array
    {
        return match ($state->seats[$seat]->role) {
            Role::ContingencyPlanner => $this->eventsToFetch($state, $seat),
            Role::Dispatcher => $this->pawnsToMove($state, $seat),
            Role::OperationsExpert => $this->stationFlights($state, $seat),
            default => [],
        };
    }

    public function fetchEvent(GameState $state, int $seat, FetchEvent $action): Transition
    {
        return new Transition(
            $state->with(playerDiscard: array_values(array_diff($state->playerDiscard, [$action->event->value])))
                ->withSeat($seat, storedEvent: $action->event)
                ->spendAction(),
            [new GameEvent('event_stored', ['seat' => $seat, 'event' => $action->event->value])],
        );
    }

    public function buildsWithoutCard(GameState $state, int $seat): bool
    {
        return $state->seats[$seat]->role === Role::OperationsExpert;
    }

    public function treatsAll(GameState $state, int $seat): bool
    {
        return $state->seats[$seat]->role === Role::Medic;
    }

    public function cardsForCure(GameState $state, int $seat): int
    {
        return $state->seats[$seat]->role === Role::Scientist ? self::CARDS_FOR_CURE_OF_SCIENTIST : Rules::CARDS_FOR_CURE;
    }

    /**
     * Get the cards that the seat can give to another player in the same city.
     *
     * @return list<string>
     */
    public function cardsToGive(GameState $state, int $seat): array
    {
        $holder = $state->seats[$seat];

        return array_values(array_filter($holder->cards, fn (string $card) => $holder->role === Role::Researcher
            ? isset($this->map->cities[$card])
            : $card === $holder->cityId));
    }

    /**
     * Whether a role keeps pieces and outbreaks of the fever away from the city (R11.8, R11.11).
     */
    public function isProtected(GameState $state, string $cityId, Fever $fever): bool
    {
        return array_any($state->seats, fn (SeatState $other) => match ($other->role) {
            Role::QuarantineSpecialist => $other->cityId === $cityId || in_array($cityId, $this->map->neighboursOf($other->cityId), true),
            Role::Medic => $other->cityId === $cityId && $state->isCured($fever),
            default => false,
        });
    }

    /**
     * Take away the pieces of cured fevers where the Medic stands (R11.7, R12.3).
     */
    public function clearCured(Transition $transition): Transition
    {
        foreach ($transition->state->seats as $seat => $other) {
            if ($other->role !== Role::Medic) {
                continue;
            }

            foreach ($transition->state->pieces[$other->cityId] ?? [] as $value => $pieces) {
                $fever = Fever::from($value);

                if ($transition->state->isCured($fever)) {
                    $transition = $transition->then(
                        $transition->state->withPieces($other->cityId, $fever, -$pieces),
                        new GameEvent('medic_cleared', ['seat' => $seat, 'cityId' => $other->cityId, 'fever' => $value, 'pieces' => $pieces]),
                    )->withEradication($fever);
                }
            }
        }

        return $transition;
    }

    /**
     * @return list<FetchEvent>
     */
    private function eventsToFetch(GameState $state, int $seat): array
    {
        return $state->seats[$seat]->storedEvent === null
            ? array_map(fn (Event $event) => new FetchEvent($event), Event::among($state->playerDiscard))
            : [];
    }

    /**
     * Every other pawn as if it were the own (R11.4), and any pawn to a city where another stands (R11.3).
     *
     * @return list<Move>
     */
    private function pawnsToMove(GameState $state, int $seat): array
    {
        $cityIds = array_unique(array_column($state->seats, 'cityId'));
        $moves = [];

        foreach ($state->seats as $owner => $other) {
            $pawn = $owner === $seat ? null : $owner;

            if ($pawn !== null) {
                array_push($moves, ...$this->movement->legalMoves($state, $seat, $pawn));
            }

            foreach (array_diff($cityIds, [$other->cityId]) as $cityId) {
                $moves[] = new Move(MoveKind::ToPawn, $cityId, $pawn);
            }
        }

        return $moves;
    }

    /**
     * @return list<Move>
     */
    private function stationFlights(GameState $state, int $seat): array
    {
        $from = $state->seats[$seat]->cityId;

        if ($state->isStationFlightUsed || ! in_array($from, $state->stations, true)) {
            return [];
        }

        $moves = [];

        foreach ($state->seats[$seat]->cards as $card) {
            if (! isset($this->map->cities[$card])) {
                continue;
            }

            foreach ($this->map->citiesExcept($from) as $cityId) {
                $moves[] = new Move(MoveKind::StationFlight, $cityId, card: $card);
            }
        }

        return $moves;
    }
}
