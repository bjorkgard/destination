<?php

namespace App\Actions\Players;

use App\Enums\GameStatus;
use App\Games\DestinationGoteborg\Transition;
use App\Models\Game;
use App\Models\GameSeat;
use App\Models\User;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\DB;

final readonly class AttachGuestGames
{
    /**
     * Get the guest seats of a browser that the player may attach: in started games where the account has no seat, and
     * not declined before. Lobby seats wait until the game starts, because a new name there could clash with another one.
     *
     * @return Builder<GameSeat>
     */
    public function offered(User $user, string $guestHash): Builder
    {
        return GameSeat::query()
            ->where('guest_hash', $guestHash)
            ->whereHas('game', fn ($games) => $games
                ->whereIn('status', [GameStatus::Playing, GameStatus::Finished])
                ->whereDoesntHave('seats', fn ($seats) => $seats->where('user_id', $user->id)))
            ->whereNotIn('id', $user->declinedGuestSeats()->select('game_seats.id'));
    }

    /**
     * Give the player the seats in the chosen games, one game at a time, and remember the other listed seats as declined.
     * Seats offered after the page was listed stay offered.
     *
     * @param  list<string>  $gameIds
     * @param  list<string>  $listedGameIds  The games the page showed.
     * @return int How many chosen games could not be attached, because the seat had gone or was refused meanwhile.
     */
    public function handle(User $user, string $guestHash, array $gameIds, array $listedGameIds): int
    {
        $offered = $this->offered($user, $guestHash)->get();
        [$chosen, $declined] = $offered->partition(fn (GameSeat $seat) => in_array($seat->game_id, $gameIds, true));

        DB::table('declined_guest_seats')->insertOrIgnore($declined
            ->filter(fn (GameSeat $seat) => in_array($seat->game_id, $listedGameIds, true))
            ->map(fn (GameSeat $seat) => ['user_id' => $user->id, 'game_seat_id' => $seat->id])
            ->values()
            ->all());

        return count($gameIds) - $chosen->filter(fn (GameSeat $seat) => $this->attach($user, $guestHash, $seat))->count();
    }

    /**
     * Attach one seat while no other request can change its game. Finished results stay as they are and now count for the
     * account. An unfinished game gets a new version, so the others see the handle.
     */
    private function attach(User $user, string $guestHash, GameSeat $seat): bool
    {
        try {
            return DB::transaction(function () use ($user, $guestHash, $seat) {
                $game = Game::query()->lockForUpdate()->find($seat->game_id);
                $seat = $game?->seats->find($seat->id);

                if ($seat?->guest_hash !== $guestHash || $game->status === GameStatus::Lobby || $game->seats->contains('user_id', $user->id)) {
                    return false;
                }

                $seat->update(['user_id' => $user->id, 'guest_hash' => null, 'name' => $user->handle]);

                if ($game->status === GameStatus::Playing) {
                    $game->advance(new Transition($game->state));
                }

                return true;
            });
        } catch (UniqueConstraintViolationException) {
            return false;
        }
    }
}
