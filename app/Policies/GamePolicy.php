<?php

namespace App\Policies;

use App\Models\Game;
use App\Models\User;
use Illuminate\Auth\Access\Response;

class GamePolicy
{
    /**
     * Only the browser session that started a game may see it and act in it. To others it does not exist.
     */
    public function play(?User $user, Game $game): Response
    {
        return in_array($game->id, session('games', []), true)
            ? Response::allow()
            : Response::denyAsNotFound();
    }
}
