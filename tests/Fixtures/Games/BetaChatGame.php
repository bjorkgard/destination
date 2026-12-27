<?php

namespace Tests\Fixtures\Games;

use App\Games\Contracts\HasChat;

/**
 * A beta game with a chat.
 */
class BetaChatGame extends CounterGame implements HasChat
{
    public const string KEY = 'beta-chat-game';

    public function key(): string
    {
        return self::KEY;
    }

    public function slug(): string
    {
        return 'beta-chat-game';
    }

    public function name(): string
    {
        return 'Beta Chat Game';
    }

    public function routesFile(): ?string
    {
        return null;
    }
}
