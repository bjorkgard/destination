<?php

namespace App\Games\DestinationGoteborg;

use App\Games\DestinationGoteborg\Actions\ClaimRoute;
use App\Games\DestinationGoteborg\Map\GameMap;
use App\Games\DestinationGoteborg\State\GameState;
use App\Games\DestinationGoteborg\State\SeatState;
use JsonSerializable;

/**
 * Everything that one seat may know. Other seats' cards and offers, both decks and the seed are left out.
 */
final readonly class SeatView implements JsonSerializable
{
    /**
     * @param  list<int>  $turnOrder
     * @param  list<VehicleType>  $faceUp
     * @param  list<VehicleType>  $cards
     * @param  list<string>  $trips
     * @param  list<string>  $offeredTrips
     * @param  list<array{carsLeft: int, score: int, cardCount: int, tripCount: int, claims: list<ClaimRoute>, trips: list<string>|null}>  $seats  The public side of every seat. Trips are null until the game ends.
     */
    private function __construct(
        public GameMap $map,
        public int $seat,
        public Phase $phase,
        public ?int $activeSeat,
        public array $turnOrder,
        public ?int $turnsLeft,
        public array $faceUp,
        public int $deckCount,
        public int $discardCount,
        public int $tripDeckCount,
        public array $cards,
        public array $trips,
        public array $offeredTrips,
        public array $seats,
    ) {}

    public static function for(GameMap $map, GameState $state, int $seat): self
    {
        $own = $state->seats[$seat];

        return new self(
            map: $map,
            seat: $seat,
            phase: $state->phase,
            activeSeat: $state->activeSeat,
            turnOrder: $state->turnOrder,
            turnsLeft: $state->turnsLeft,
            faceUp: $state->faceUp,
            deckCount: count($state->deck),
            discardCount: count($state->discard),
            tripDeckCount: count($state->tripDeck),
            cards: $own->cards,
            trips: $own->trips,
            offeredTrips: $own->offeredTrips,
            seats: array_map(fn (SeatState $other) => [
                'carsLeft' => $other->carsLeft,
                'score' => $other->score,
                'cardCount' => count($other->cards),
                'tripCount' => count($other->trips),
                'claims' => $other->claims,
                'trips' => $state->phase === Phase::Finished ? $other->trips : null,
            ], $state->seats),
        );
    }

    /**
     * Only the fields listed here are sent. The map is the same for everyone and is delivered separately.
     *
     * @return array<string, mixed>
     */
    public function jsonSerialize(): array
    {
        return [
            'seat' => $this->seat,
            'phase' => $this->phase,
            'activeSeat' => $this->activeSeat,
            'turnOrder' => $this->turnOrder,
            'turnsLeft' => $this->turnsLeft,
            'faceUp' => $this->faceUp,
            'deckCount' => $this->deckCount,
            'discardCount' => $this->discardCount,
            'tripDeckCount' => $this->tripDeckCount,
            'cards' => $this->cards,
            'trips' => $this->trips,
            'offeredTrips' => $this->offeredTrips,
            'seats' => $this->seats,
        ];
    }
}
