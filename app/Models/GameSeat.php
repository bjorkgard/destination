<?php

namespace App\Models;

use App\Enums\BotLevel;
use Database\Factories\GameSeatFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Carbon;

/**
 * @property int $id
 * @property string $game_id
 * @property int $seat The number that the engine knows the seat by, from 0. It follows the order in which the seats were taken.
 * @property string $name
 * @property BotLevel|null $bot_level Null for a person.
 * @property string|null $guest_hash The hash of the token in the person's browser.
 * @property bool $is_host
 * @property Carbon|null $joined_at
 * @property int $missed_turns Turns in a row whose time ran out.
 * @property bool $held_by_bot Whether a bot plays for the person.
 * @property Carbon|null $left_at When the person left for good.
 * @property int $acted_version The version of the game that the person made their last move in, or 0.
 */
#[Fillable(['seat', 'name', 'bot_level', 'guest_hash', 'is_host', 'joined_at', 'missed_turns', 'held_by_bot', 'left_at', 'acted_version'])]
#[Hidden(['guest_hash'])]
class GameSeat extends Model
{
    /** @use HasFactory<GameSeatFactory> */
    use HasFactory;

    public const array BOT_NAMES = [
        'Anna', 'Anders', 'Birgitta', 'Bengt', 'Elin', 'Erik', 'Ingrid', 'Johan', 'Karin', 'Lars', 'Maja', 'Nils',
    ];

    public $timestamps = false;

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'bot_level' => BotLevel::class,
            'is_host' => 'boolean',
            'joined_at' => 'datetime',
            'held_by_bot' => 'boolean',
            'left_at' => 'datetime',
        ];
    }
}
