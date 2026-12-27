<?php

namespace App\Models;

use Database\Factories\ChatMessageFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * What a person wrote to the others in a match. `chat:clean` deletes it when the chat has closed.
 *
 * @property int $id
 * @property string $game_id
 * @property int $game_seat_id
 * @property string $text One line of plain text.
 * @property-read GameSeat $seat
 */
#[Fillable(['game_seat_id', 'text'])]
class ChatMessage extends Model
{
    /** @use HasFactory<ChatMessageFactory> */
    use HasFactory;

    public const int MAX_LENGTH = 300;

    public $timestamps = false;

    /**
     * @return BelongsTo<GameSeat, $this>
     */
    public function seat(): BelongsTo
    {
        return $this->belongsTo(GameSeat::class, 'game_seat_id');
    }
}
