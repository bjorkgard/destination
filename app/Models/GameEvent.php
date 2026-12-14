<?php

namespace App\Models;

use Database\Factories\GameEventFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

/**
 * @property int $id
 * @property string $game_id
 * @property int $sequence
 * @property int $version The version of the game that the event is part of.
 * @property string $type
 * @property array<string, mixed> $public What every seat may know.
 * @property array<int, array<string, mixed>> $private What only one seat may know, by seat.
 */
#[Fillable(['sequence', 'version', 'type', 'public', 'private'])]
#[Hidden(['private'])]
class GameEvent extends Model
{
    /** @use HasFactory<GameEventFactory> */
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
            'public' => 'array',
            'private' => 'array',
        ];
    }
}
