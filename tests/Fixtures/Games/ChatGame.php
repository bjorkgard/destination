<?php

namespace Tests\Fixtures\Games;

use App\Games\Contracts\HasChat;

/**
 * A public game with a chat.
 */
class ChatGame extends PublicCounterGame implements HasChat
{
    public const string KEY = 'chat-game';

    public function key(): string
    {
        return self::KEY;
    }

    public function slug(): string
    {
        return 'chat-game';
    }

    public function name(): string
    {
        return 'Chat Game';
    }
}
