<?php

namespace App\Games\FourFevers\Simulation;

use App\Games\FourFevers\Loss;
use App\Games\FourFevers\Role;

final readonly class SimulatedMatch
{
    /**
     * @param  list<Role>  $roles  By seat.
     * @param  Loss|null  $loss  Null when the team won.
     * @param  int  $turns  Turns of the whole team, with the one where the match ended.
     * @param  int  $cures  Fevers cured.
     */
    public function __construct(
        public array $roles,
        public ?Loss $loss,
        public int $turns,
        public int $cures,
    ) {}
}
