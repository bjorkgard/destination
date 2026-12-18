<?php

namespace App\Games\DestinationGoteborg\Map;

use App\Games\DestinationGoteborg\VehicleType;

final readonly class Route
{
    /**
     * @param  VehicleType|null  $type  Null for a grey route.
     * @param  string|null  $parallel  ID of the other route between the same stations.
     */
    public function __construct(
        public string $id,
        public string $from,
        public string $to,
        public int $length,
        public ?VehicleType $type,
        public ?string $parallel,
        public bool $retired,
    ) {}

    public function otherEnd(string $stationId): string
    {
        return $stationId === $this->from ? $this->to : $this->from;
    }
}
