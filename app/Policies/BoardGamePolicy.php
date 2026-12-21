<?php

namespace App\Policies;

use App\Games\GameRegistry;
use App\Models\BoardGame;
use App\Models\User;
use Illuminate\Auth\Access\Response;

/**
 * Decides by the manifest of the game's key, so a board game that is not stored can be asked about too. To those without
 * access the game does not exist.
 */
class BoardGamePolicy
{
    public function __construct(private GameRegistry $games) {}

    public function view(?User $user, BoardGame $boardGame): Response
    {
        return $this->games->isVisibleTo($boardGame->key, $user)
            ? Response::allow()
            : Response::denyAsNotFound();
    }

    /**
     * Whoever may see a game may play it.
     */
    public function play(?User $user, BoardGame $boardGame): Response
    {
        return $this->view($user, $boardGame);
    }
}
