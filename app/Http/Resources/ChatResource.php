<?php

namespace App\Http\Resources;

use App\Events\GameChanged;
use App\Models\Game;
use Illuminate\Support\Facades\Gate;

/**
 * What a game sends to its page for the chat of a match.
 */
final class ChatResource
{
    /**
     * Get the chat for the person who asks. Null when they have none: see GamePolicy::chat().
     *
     * @return array{gameId: string, channel: string}|null
     */
    public static function for(Game $game): ?array
    {
        return Gate::allows('chat', $game)
            ? ['gameId' => $game->id, 'channel' => GameChanged::channel($game->id, $game->board_game_key, '.chat')->name]
            : null;
    }
}
