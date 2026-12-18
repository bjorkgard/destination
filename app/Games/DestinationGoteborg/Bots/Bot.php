<?php

namespace App\Games\DestinationGoteborg\Bots;

use App\Games\DestinationGoteborg\Actions\Action;
use App\Games\DestinationGoteborg\SeatView;
use Random\Randomizer;

interface Bot
{
    /**
     * @param  non-empty-list<Action>  $legalActions
     * @return Action One of the legal actions.
     */
    public function choose(SeatView $view, array $legalActions, Randomizer $random): Action;
}
