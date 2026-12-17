<?php

namespace App\Models;

use Database\Factories\SharedFlightFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Carbon;
use Illuminate\Support\Str;

/**
 * A link that anyone may watch the flight of one seat with, until its owner deletes it.
 *
 * @property int $id
 * @property string $token 22 random base62 characters.
 * @property int $game_seat_id
 * @property Carbon|null $created_at
 * @property Carbon|null $updated_at
 * @property-read GameSeat $seat
 */
#[Fillable(['game_seat_id'])]
class SharedFlight extends Model
{
    /** @use HasFactory<SharedFlightFactory> */
    use HasFactory;

    protected static function booted(): void
    {
        // Str::random takes its characters from random_bytes, all of them letters and digits.
        static::creating(fn (SharedFlight $flight) => $flight->token ??= Str::random(22));
    }

    /**
     * @return BelongsTo<GameSeat, $this>
     */
    public function seat(): BelongsTo
    {
        return $this->belongsTo(GameSeat::class, 'game_seat_id');
    }

    /**
     * Where the picture of the route is kept on the public disk.
     */
    public function previewPath(): string
    {
        return "flights/{$this->token}.webp";
    }

    public function getRouteKeyName(): string
    {
        return 'token';
    }
}
