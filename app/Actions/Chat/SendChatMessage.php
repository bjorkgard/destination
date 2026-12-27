<?php

namespace App\Actions\Chat;

use App\Events\ChatChanged;
use App\Models\Game;
use App\Models\User;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;

final readonly class SendChatMessage
{
    /**
     * Store a message while neither the match nor its seats can change, and tell the browsers. Who may write is asked
     * again, because the person can have left while the message waited. The match is locked but never written: that would
     * make the others' moves outdated.
     *
     * @param  int  $seatNumber  The seat that the page shows as the sender's own.
     * @return bool False, and nothing is stored, when the sender sits in another seat by now.
     *
     * @throws AuthorizationException When the sender may no longer write.
     */
    public function handle(Game $game, string $guestHash, ?User $user, int $seatNumber, string $text): bool
    {
        return DB::transaction(function () use ($game, $guestHash, $user, $seatNumber, $text) {
            $match = Game::query()->lockForUpdate()->find($game->id) ?? throw (new AuthorizationException)->asNotFound();
            // Deleting an account changes a seat without locking the match, so the seats are locked too.
            $match->setRelation('seats', $match->seats()->lockForUpdate()->get());
            Gate::forUser($user)->authorize('chat', $match);
            $seat = $match->seatOf($guestHash, $user);

            if ($seat?->seat !== $seatNumber) {
                return false;
            }

            $match->chatMessages()->create(['game_seat_id' => $seat->id, 'text' => $text]);
            ChatChanged::dispatch($match->id, $match->board_game_key);

            return true;
        });
    }
}
