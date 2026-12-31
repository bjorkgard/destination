<?php

namespace App\Games\FourFevers\Bots;

use App\Games\FourFevers\Actions\Action;
use App\Games\FourFevers\State\GameState;
use Random\Randomizer;

interface Bot
{
    /**
     * A bot remembers nothing of the match. After a no the caller leaves out every question to that seat for the rest of
     * the turn, and names the seat. Otherwise the bot can ask again and again.
     *
     * @param  GameState  $seen  The position without its secrets, see GameState::withoutSecrets().
     * @param  int  $seat  The seat to act, which the bot plays.
     * @param  non-empty-list<Action>  $legalActions  In the order of Engine::legalActions().
     * @param  list<int>  $refusingSeats  Who has said no to the seat in this turn, for a bot that plans ahead.
     * @return Action One of the legal actions.
     */
    public function choose(GameState $seen, int $seat, array $legalActions, Randomizer $random, array $refusingSeats = []): Action;
}
