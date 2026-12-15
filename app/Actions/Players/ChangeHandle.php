<?php

namespace App\Actions\Players;

use App\Concerns\HandleValidationRules;
use App\Enums\GameStatus;
use App\Models\Game;
use App\Models\ReleasedHandle;
use App\Models\User;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

final readonly class ChangeHandle
{
    use HandleValidationRules;

    /**
     * Give the player a handle. A former one is released for good, and the change counts towards the limit. The seats of
     * the player in unfinished games take the new handle.
     *
     * @throws ValidationException When someone took the handle meanwhile, or the name is in use in a room the player sits in.
     */
    public function handle(User $user, string $handle): void
    {
        if ($user->handle === $handle) {
            return;
        }

        $this->refuseNameInUseInLobby($user, $handle);

        try {
            DB::transaction(function () use ($user, $handle) {
                if ($user->handle !== null) {
                    if (Str::lower($user->handle) !== Str::lower($handle)) {
                        ReleasedHandle::release($user->handle, $user->id);
                    }

                    $user->handle_changed_at = now();
                }

                $user->handle = $handle;
                $user->save();

                $user->seats()
                    ->whereIn('game_id', Game::query()->select('id')->where('status', '!=', GameStatus::Finished))
                    ->update(['name' => $handle]);
            });
        } catch (UniqueConstraintViolationException) {
            throw $this->takenHandleException();
        }
    }

    /**
     * Refuse a handle that another seat in a room the player has not left or started yet has as its name, in any case.
     *
     * @throws ValidationException
     */
    private function refuseNameInUseInLobby(User $user, string $handle): void
    {
        $room = Game::query()
            ->where('status', GameStatus::Lobby)
            ->whereHas('seats', fn ($seats) => $seats->where('user_id', $user->id))
            ->with('seats')
            ->get()
            ->first(fn (Game $room) => $room->seats->where('user_id', '!=', $user->id)->contains(fn ($seat) => Str::lower($seat->name) === Str::lower($handle)));

        if ($room !== null) {
            throw ValidationException::withMessages([
                'handle' => __('Someone in room :code already has the name :name.', ['code' => $room->code, 'name' => $handle]),
            ]);
        }
    }
}
