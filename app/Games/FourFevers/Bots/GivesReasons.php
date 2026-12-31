<?php

namespace App\Games\FourFevers\Bots;

use App\Games\FourFevers\Actions\Action;
use App\Games\FourFevers\State\GameState;

interface GivesReasons
{
    /**
     * @param  GameState  $seen  The position that the bot chose in, without its secrets.
     * @param  Action  $action  What it chose.
     * @return Reason|null Null when the action needs none or helps nothing.
     */
    public function reasonFor(GameState $seen, int $seat, Action $action): ?Reason;
}
