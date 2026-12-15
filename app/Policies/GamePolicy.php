<?php

namespace App\Policies;

use App\Enums\GameStatus;
use App\Http\Middleware\IdentifyGuest;
use App\Models\Game;
use App\Models\GameSeat;
use App\Models\User;
use Illuminate\Auth\Access\Response;

/**
 * A seat belongs to the guest of a browser, or to a player whichever browser they are logged in with.
 */
class GamePolicy
{
    /**
     * Only a guest with a seat may see a started game and act in it. To others it does not exist.
     */
    public function play(?User $user, Game $game): Response
    {
        return $game->status !== GameStatus::Lobby && $this->seat($game, $user) !== null
            ? Response::allow()
            : Response::denyAsNotFound();
    }

    /**
     * Only the host may add bots to a room and start the game.
     */
    public function host(?User $user, Game $room): Response
    {
        return $this->seat($room, $user)?->is_host
            ? Response::allow()
            : Response::deny(__('Only the host can do that.'));
    }

    /**
     * Everyone may give up their own seat in a room. The host may remove the others.
     */
    public function removeSeat(?User $user, Game $room, GameSeat $seat): Response
    {
        return $this->seat($room, $user)?->is($seat)
            ? Response::allow()
            : $this->host($user, $room);
    }

    private function seat(Game $game, ?User $user): ?GameSeat
    {
        return $game->seatOf(IdentifyGuest::hash(request()), $user);
    }
}
