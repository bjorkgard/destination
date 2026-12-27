<?php

use App\Models\BoardGame;
use App\Models\Game;
use App\Models\User;
use Illuminate\Support\Facades\Broadcast;
use Illuminate\Support\Facades\Gate;

// The private channels of a match and of its chat, see GameChanged::channel(). No guest is known here, so only the user of a seat counts.
$sitsInMatch = function (?User $user, string $id): bool {
    $game = $user === null ? null : Game::query()->find($id);

    return $game !== null
        && Gate::forUser($user)->allows('view', new BoardGame(['key' => $game->board_game_key]))
        && $game->seats()->where('user_id', $user->id)->whereNull('left_at')->exists();
};

Broadcast::channel('games.{id}', $sitsInMatch);
Broadcast::channel('games.{id}.chat', $sitsInMatch);
