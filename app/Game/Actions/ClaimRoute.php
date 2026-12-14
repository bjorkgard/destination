<?php

namespace App\Game\Actions;

use App\Game\VehicleType;

final readonly class ClaimRoute implements Action
{
    /**
     * @param  VehicleType|null  $type  The type that pays beside the taxis. Null only when taxis pay for the whole route.
     */
    public function __construct(
        public string $routeId,
        public ?VehicleType $type,
        public int $taxis,
    ) {}
}
