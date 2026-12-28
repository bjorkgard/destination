<?php

namespace App\Games\FourFevers;

use App\Games\FourFevers\Actions\Move;
use App\Games\FourFevers\Map\CityMap;
use App\Games\FourFevers\Map\Link;
use App\Games\FourFevers\State\GameState;

/**
 * Lists the four ways to move (R5.1 to R5.4) and carries out every move, for any pawn and whoever pays.
 */
final readonly class Movement
{
    public function __construct(private CityMap $map) {}

    /**
     * @param  int  $seat  Moves the pawn and pays with cards from the own hand.
     * @param  int|null  $pawn  The seat of the pawn. Null is the own pawn.
     * @return list<Move>
     */
    public function legalMoves(GameState $state, int $seat, ?int $pawn = null): array
    {
        $from = $state->seats[$pawn ?? $seat]->cityId;
        $cards = $state->seats[$seat]->cards;
        $moves = [];

        foreach ($this->map->neighboursOf($from) as $cityId) {
            $moves[] = new Move(MoveKind::DriveOrFerry, $cityId, $pawn);
        }

        if (in_array($from, $state->stations, true)) {
            foreach (array_diff($state->stations, [$from]) as $cityId) {
                $moves[] = new Move(MoveKind::ShuttleFlight, $cityId, $pawn);
            }
        }

        foreach (array_diff($cards, [$from]) as $card) {
            if (isset($this->map->cities[$card])) {
                $moves[] = new Move(MoveKind::DirectFlight, $card, $pawn);
            }
        }

        if (in_array($from, $cards, true)) {
            foreach ($this->map->citiesExcept($from) as $cityId) {
                $moves[] = new Move(MoveKind::CharterFlight, $cityId, $pawn);
            }
        }

        return $moves;
    }

    /**
     * Get the city card that the move costs.
     */
    public function cardFor(GameState $state, int $seat, Move $action): ?string
    {
        return match ($action->kind) {
            MoveKind::DirectFlight => $action->cityId,
            MoveKind::CharterFlight => $state->seats[$action->pawn ?? $seat]->cityId,
            MoveKind::StationFlight => $action->card,
            MoveKind::DriveOrFerry, MoveKind::ShuttleFlight, MoveKind::ToPawn, MoveKind::Airlift => null,
        };
    }

    /**
     * Every way takes an action, except Airlift.
     */
    public function move(GameState $state, int $seat, Move $action): Transition
    {
        $pawn = $action->pawn ?? $seat;
        $from = $state->seats[$pawn]->cityId;
        $card = $this->cardFor($state, $seat, $action);
        $link = $action->kind === MoveKind::DriveOrFerry
            ? array_find($this->map->linksOf($from), fn (Link $link) => $link->otherEnd($from) === $action->cityId)
            : null;

        $state = $state->withDiscarded($seat, $card === null ? [] : [$card])
            ->withSeat($pawn, cityId: $action->cityId)
            ->with(isStationFlightUsed: $state->isStationFlightUsed || $action->kind === MoveKind::StationFlight);

        return new Transition(
            $action->kind === MoveKind::Airlift ? $state : $state->spendAction(),
            [new GameEvent($action->pawn === null ? 'pawn_moved' : 'pawn_moved_by_other', [
                'seat' => $pawn,
                ...($action->pawn === null ? [] : ['movedBy' => $seat]),
                'from' => $from,
                'to' => $action->cityId,
                'kind' => $action->kind->value,
                'link' => $link?->kind->value,
                'card' => $card,
            ])],
        );
    }
}
