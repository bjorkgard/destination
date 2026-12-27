<?php

namespace App\Http\Controllers\Games;

use App\Actions\Chat\SendChatMessage;
use App\Http\Controllers\Controller;
use App\Http\Middleware\IdentifyGuest;
use App\Http\Requests\Games\StoreChatMessageRequest;
use App\Models\ChatMessage;
use App\Models\Game;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Response;

class ChatController extends Controller
{
    private const int NEWEST = 100;

    /**
     * Get the newest messages, oldest first. The page knows the names by seat, so none is sent.
     */
    public function index(Game $game): JsonResponse
    {
        $messages = $game->chatMessages()->with('seat')->latest('id')->limit(self::NEWEST)->get();

        return response()->json($messages->reverse()->values()->map(fn (ChatMessage $message) => [
            'id' => $message->id,
            'seat' => $message->seat->seat,
            'text' => $message->text,
        ]));
    }

    /**
     * Send a message. It gets 409 when the page shows another seat than the sender has now.
     */
    public function store(StoreChatMessageRequest $request, Game $game, SendChatMessage $sendChatMessage): Response
    {
        $isSent = $sendChatMessage->handle($game, IdentifyGuest::hash($request), $request->user(), $request->integer('seat'), $request->string('text')->value());

        return response()->noContent($isSent ? Response::HTTP_NO_CONTENT : Response::HTTP_CONFLICT);
    }
}
