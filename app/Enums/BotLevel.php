<?php

namespace App\Enums;

use App\Game\Bots\Bot;
use App\Game\Bots\EasyBot;
use App\Game\Bots\NormalBot;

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
