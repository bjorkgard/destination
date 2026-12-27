<?php

namespace App\Policies;

use App\Enums\GameStatus;
use App\Games\DestinationGoteborg\Actions\PlanFlight;
use App\Games\GameRegistry;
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
     * Only people with a seat may read and write in the chat, in a match where people meet and whose game has one. It
     * closes a day after the match ends, which is when the match last changed. To others it does not exist.
     */
    public function chat(?User $user, Game $game): Response
    {
        $registry = app(GameRegistry::class);

        return $this->play($user, $game)->allowed()
            && $game->isRoom()
            && $registry->hasChat($game->board_game_key)
            && $registry->isVisibleTo($game->board_game_key, $user)
            && ($game->status !== GameStatus::Finished || $game->updated_at?->gte(now()->subHours(Game::CHAT_HOURS)))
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

    /**
     * Only a player may share the flight of their own seat, once the game is finished and the seat has a route. A guest
     * watches it and registers to share it.
     */
    public function shareFlight(?User $user, Game $game): Response
    {
        $seat = $this->seat($game, $user);

        return $user !== null && $seat?->user_id === $user->id && app(PlanFlight::class)->handle($seat) !== null
            ? Response::allow()
            : Response::deny();
    }

    private function seat(Game $game, ?User $user): ?GameSeat
    {
        return $game->seatOf(IdentifyGuest::hash(request()), $user);
    }
}
