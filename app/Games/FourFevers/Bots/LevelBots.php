<?php

namespace App\Games\FourFevers\Bots;

use App\Enums\BotLevel;

/**
 * The levels that the game offers, each with the bot that plays it.
 */
final class LevelBots
{
    /** Plays the seat of a person who is away. */
    public const BotLevel TAKEOVER = BotLevel::Normal;

    private const array BOTS = [
        BotLevel::Easy->value => EasyBot::class,
        BotLevel::Normal->value => NormalBot::class,
        BotLevel::Hard->value => HardBot::class,
    ];

    /**
     * @return list<BotLevel>
     */
    public static function levels(): array
    {
        return array_map(BotLevel::from(...), array_keys(self::BOTS));
    }

    public static function for(BotLevel $level): Bot
    {
        return app(self::BOTS[$level->value]);
    }
}
