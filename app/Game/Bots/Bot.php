<?php

namespace App\Game\Bots;

use App\Game\Actions\Action;
use App\Game\SeatView;
use Random\Randomizer;

interface Bot
{
    /**
     * @param  non-empty-list<Action>  $legalActions
     * @return Action One of the legal actions.
     */
    public function choose(SeatView $view, array $legalActions, Randomizer $random): Action;
}
