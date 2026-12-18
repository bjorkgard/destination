<?php

namespace App\Games\DestinationGoteborg\State;

use App\Games\DestinationGoteborg\Phase;
use App\Games\DestinationGoteborg\VehicleType;

/**
 * Everything about one game, secrets included. Show a player SeatView instead.
 */
final readonly class GameState
{
    /**
     * @param  int  $shuffleCount  How many shuffles the seed has been used for.
     * @param  int|null  $activeSeat  Null while starting trips are chosen and after the game.
     * @param  list<int>  $turnOrder
     * @param  list<SeatState>  $seats
     * @param  list<VehicleType>  $deck  The next card is first.
     * @param  list<VehicleType>  $discard
     * @param  list<VehicleType>  $faceUp
     * @param  list<string>  $tripDeck  The next trip is first.
     * @param  int  $consecutivePasses  Passes since the last other action.
     * @param  int|null  $turnsLeft  Null until the last round starts.
     */
    public function __construct(
        public string $seed,
        public int $shuffleCount,
        public Phase $phase,
        public ?int $activeSeat,
        public array $turnOrder,
        public array $seats,
        public array $deck,
        public array $discard,
        public array $faceUp,
        public array $tripDeck,
        public int $consecutivePasses = 0,
        public ?int $turnsLeft = null,
    ) {}

    public function with(mixed ...$changes): self
    {
        return new self(...[...get_object_vars($this), ...$changes]);
    }

    public function withSeat(int $seat, mixed ...$changes): self
    {
        return $this->with(seats: array_replace($this->seats, [$seat => $this->seats[$seat]->with(...$changes)]));
    }

    /**
     * Get the seat that acts next. While several seats choose starting trips, which they may do in any order, it is the first of them.
     */
    public function seatToAct(): ?int
    {
        return $this->activeSeat ?? array_find_key($this->seats, fn (SeatState $seat) => $seat->offeredTrips !== []);
    }

    /**
     * @return array<string, mixed>
     */
    public function toArray(): array
    {
        return [
            ...get_object_vars($this),
            'phase' => $this->phase->value,
            'seats' => array_map(fn (SeatState $seat) => $seat->toArray(), $this->seats),
            'deck' => array_column($this->deck, 'value'),
            'discard' => array_column($this->discard, 'value'),
            'faceUp' => array_column($this->faceUp, 'value'),
        ];
    }

    /**
     * @param  array<string, mixed>  $data
     */
    public static function fromArray(array $data): self
    {
        return new self(...[
            ...$data,
            'phase' => Phase::from($data['phase']),
            'seats' => array_map(SeatState::fromArray(...), $data['seats']),
            'deck' => array_map(VehicleType::from(...), $data['deck']),
            'discard' => array_map(VehicleType::from(...), $data['discard']),
            'faceUp' => array_map(VehicleType::from(...), $data['faceUp']),
        ]);
    }
}
