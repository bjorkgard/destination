<?php

namespace App\Policies;

use App\Enums\GameStatus;
use App\Http\Middleware\IdentifyGuest;
use App\Models\Game;
use App\Models\GameSeat;
use App\Models\User;
use Illuminate\Auth\Access\Response;

/**
 * People are guests, also when they are logged in, so the user is never asked for.
 */
class GamePolicy
{
    /**
     * Only a guest with a seat may see a started game and act in it. To others it does not exist.
     */
    public function play(?User $user, Game $game): Response
    {
        return $game->status !== GameStatus::Lobby && $this->seat($game) !== null
            ? Response::allow()
            : Response::denyAsNotFound();
    }

    /**
     * Only the host may add bots to a room and start the game.
     */
    public function host(?User $user, Game $room): Response
    {
        return $this->seat($room)?->is_host
            ? Response::allow()
            : Response::deny(__('Only the host can do that.'));
    }

    /**
     * Everyone may give up their own seat in a room. The host may remove the others.
     */
    public function removeSeat(?User $user, Game $room, GameSeat $seat): Response
    {
        return $this->seat($room)?->is($seat)
            ? Response::allow()
            : $this->host($user, $room);
    }

    private function seat(Game $game): ?GameSeat
    {
        return $game->seatOf(IdentifyGuest::hash(request()));
    }
}
