<?php

namespace App\Models;

use App\Enums\BotLevel;
use Database\Factories\GameSeatFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

/**
 * @property int $id
 * @property string $game_id
 * @property int $seat
 * @property string $name
 * @property BotLevel|null $bot_level Null for a person.
 */
#[Fillable(['seat', 'name', 'bot_level'])]
class GameSeat extends Model
{
    /** @use HasFactory<GameSeatFactory> */
    use HasFactory;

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
        ];
    }
}
