<?php

namespace App\Actions\Players;

use App\Actions\Games\RemoveSeat;
use App\Enums\GameStatus;
use App\Models\Game;
use App\Models\GameSeat;
use App\Models\ReleasedHandle;
use App\Models\SharedFlight;
use App\Models\User;
use Illuminate\Support\Facades\DB;

final readonly class DeleteAccount
{
    public function __construct(private RemoveSeat $removeSeat) {}

    /**
     * Delete the account. It leaves the rooms that have not started as a person leaving would. Its other seats keep their results for the others, under a name that tells nobody who sat there and without flight links, and
     * its handle can never be taken again.
     */
    public function handle(User $user): void
    {
        DB::transaction(function () use ($user) {
            Game::query()
                ->where('status', GameStatus::Lobby)
                ->whereHas('seats', fn ($seats) => $seats->where('user_id', $user->id))
                ->with('seats')
                ->each(fn (Game $room) => $this->removeSeat->handle($room, $room->seats->firstWhere('user_id', $user->id)));

            // The seats stay for the others, so their flight links are deleted on their own.
            SharedFlight::query()->whereIn('game_seat_id', $user->seats()->select('id'))->delete();
            $user->seats()->update(['user_id' => null, 'name' => GameSeat::FORMER_PLAYER_NAME]);

            if ($user->handle !== null) {
                ReleasedHandle::release($user->handle, null);
            }

            // Sessions keep the address and browser of whoever was logged in.
            DB::table(config()->string('session.table'))->where('user_id', $user->id)->delete();
            DB::table(config()->string('auth.passwords.users.table'))->where('email', $user->email)->delete();

            $user->delete();
        });
    }
}
