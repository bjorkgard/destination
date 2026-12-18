<?php

namespace App\Enums;

use App\Games\DestinationGoteborg\Bots\Bot;
use App\Games\DestinationGoteborg\Bots\EasyBot;
use App\Games\DestinationGoteborg\Bots\NormalBot;

enum BotLevel: string
{
    case Easy = 'easy';
    case Normal = 'normal';

    public function bot(): Bot
    {
        return app(match ($this) {
            self::Easy => EasyBot::class,
            self::Normal => NormalBot::class,
        });
    }
}
