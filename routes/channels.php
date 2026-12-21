<?php

use App\Models\BoardGame;
use App\Models\Game;
use App\Models\User;
use Illuminate\Support\Facades\Broadcast;
use Illuminate\Support\Facades\Gate;

// The private channel of a match, see GameChanged::channel(). No guest is known here, so only the user of a seat counts.
Broadcast::channel('games.{id}', function (?User $user, string $id): bool {
    $game = $user === null ? null : Game::query()->find($id);

    return $game !== null
        && Gate::forUser($user)->allows('view', new BoardGame(['key' => $game->board_game_key]))
        && $game->seats()->where('user_id', $user->id)->whereNull('left_at')->exists();
});
