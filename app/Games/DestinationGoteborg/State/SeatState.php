<?php

namespace App\Games\DestinationGoteborg\State;

use App\Games\DestinationGoteborg\Actions\ClaimRoute;
use App\Games\DestinationGoteborg\Rules;
use App\Games\DestinationGoteborg\VehicleType;

final readonly class SeatState
{
    /**
     * @param  list<VehicleType>  $cards
     * @param  list<string>  $offeredTrips  IDs of the trips the seat must choose from now.
     * @param  list<string>  $trips  IDs of the trips the seat has kept.
     * @param  list<ClaimRoute>  $claims  The claimed routes with how each was paid.
     * @param  int  $score  Points for claimed routes. Trips and the longest route are added when the game ends.
     */
    public function __construct(
        public array $cards,
        public array $offeredTrips,
        public array $trips = [],
        public array $claims = [],
        public int $carsLeft = Rules::CARS,
        public int $score = 0,
    ) {}

    public function with(mixed ...$changes): self
    {
        return new self(...[...get_object_vars($this), ...$changes]);
    }

    public function count(VehicleType $type): int
    {
        return count(array_keys($this->cards, $type, true));
    }

    /**
     * @return array<string, mixed>
     */
    public function toArray(): array
    {
        return [
            'cards' => array_column($this->cards, 'value'),
            'offeredTrips' => $this->offeredTrips,
            'trips' => $this->trips,
            'claims' => array_map(fn (ClaimRoute $claim) => [
                'routeId' => $claim->routeId,
                'type' => $claim->type?->value,
                'taxis' => $claim->taxis,
            ], $this->claims),
            'carsLeft' => $this->carsLeft,
            'score' => $this->score,
        ];
    }

    /**
     * @param  array<string, mixed>  $data
     */
    public static function fromArray(array $data): self
    {
        return new self(...[
            ...$data,
            'cards' => array_map(VehicleType::from(...), $data['cards']),
            'claims' => array_map(fn (array $claim) => new ClaimRoute(
                $claim['routeId'],
                $claim['type'] === null ? null : VehicleType::from($claim['type']),
                $claim['taxis'],
            ), $data['claims']),
        ]);
    }
}
