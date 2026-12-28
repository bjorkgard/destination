<?php

namespace App\Games\FourFevers\Bots;

use App\Games\FourFevers\Actions\Action;
use App\Games\FourFevers\State\GameState;
use Random\Randomizer;

interface Bot
{
    /**
     * A bot remembers nothing. After a no the position is as it was, so the caller leaves out the action that was declined
     * until the position changes. Otherwise the bot can ask for the same thing forever.
     *
     * @param  GameState  $seen  The position without its secrets, see GameState::withoutSecrets().
     * @param  int  $seat  The seat to act, which the bot plays.
     * @param  non-empty-list<Action>  $legalActions  In the order of Engine::legalActions().
     * @return Action One of the legal actions.
     */
    public function choose(GameState $seen, int $seat, array $legalActions, Randomizer $random): Action;
}
