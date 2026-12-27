<?php

namespace App\Http\Controllers\Games;

use App\Events\ChatTyping;
use App\Http\Controllers\Controller;
use App\Models\Game;
use Illuminate\Http\Response;

class ChatTypingController extends Controller
{
    /**
     * Tell the others in the match that someone is writing.
     */
    public function store(Game $game): Response
    {
        broadcast(new ChatTyping($game->id, $game->board_game_key))->toOthers();

        return response()->noContent();
    }
}
