<?php

namespace App\Models;

use App\Enums\BotLevel;
use Database\Factories\GameSeatFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Carbon;

/**
 * @property int $id
 * @property string $game_id
 * @property int $seat The number that the engine knows the seat by, from 0. It follows the order in which the seats were taken.
 * @property string $name
 * @property BotLevel|null $bot_level Null for a person.
 * @property string|null $guest_hash The hash of the token in the browser of a guest. Null for a player, who sits by the account.
 * @property bool $is_host
 * @property Carbon|null $joined_at
 * @property int $missed_turns Turns in a row whose time ran out.
 * @property bool $held_by_bot Whether a bot plays for the person.
 * @property Carbon|null $left_at When the person left for good.
 * @property int $acted_version The version of the game that the person made their last move in, or 0.
 * @property int|null $user_id The player who sits here, null for a guest or a bot. One account has one seat in a game at most.
 * @property int|null $score The final results, null until the game is finished.
 * @property int|null $placement From 1. Seats that tie on everything share it. A game that implements SharesResult gives all 1 on a win and 2 on a loss.
 * @property int|null $trips_completed
 * @property int|null $trips_missed
 * @property int|null $longest_route In cars.
 * @property array<string, int>|null $cars_by_type Cars by the value of the vehicle type that paid for them.
 * @property list<string>|null $claimed_routes Route IDs in the order they were claimed.
 * @property bool $left_early Whether a bot held the seat of the person at the end. It keeps its score and placement, but never wins.
 * @property Carbon|null $finished_at
 * @property-read Game $game
 * @property-read User|null $user
 */
#[Fillable([
    'seat', 'name', 'bot_level', 'guest_hash', 'is_host', 'joined_at', 'missed_turns', 'held_by_bot', 'left_at', 'acted_version',
    'user_id', 'score', 'placement', 'trips_completed', 'trips_missed', 'longest_route', 'cars_by_type', 'claimed_routes', 'left_early',
    'finished_at',
])]
#[Hidden(['guest_hash'])]
class GameSeat extends Model
{
    /** @use HasFactory<GameSeatFactory> */
    use HasFactory;

    public const array BOT_NAMES = [
        'Anna', 'Anders', 'Birgitta', 'Bengt', 'Elin', 'Erik', 'Ingrid', 'Johan', 'Karin', 'Lars', 'Maja', 'Nils',
    ];

    /** The name of a seat whose account was deleted. */
    public const string FORMER_PLAYER_NAME = 'Former player';

    public $timestamps = false;

    /**
     * @return BelongsTo<Game, $this>
     */
    public function game(): BelongsTo
    {
        return $this->belongsTo(Game::class);
    }

    /**
     * @return BelongsTo<User, $this>
     */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    /**
     * Whether the seat belongs to the guest of this browser or to the player who is logged in.
     */
    public function isOf(string $guestHash, ?User $user): bool
    {
        return $this->guest_hash === $guestHash || ($user !== null && $this->user_id === $user->id);
    }

    /**
     * Whether the person won the finished game. One whose seat a bot held at the end never did.
     */
    public function hasWon(): bool
    {
        return $this->placement === 1 && ! $this->left_early;
    }

    /**
     * Get the columns that give a new seat to the player who is logged in, or else to the guest of this browser.
     *
     * @return array{user_id: int}|array{guest_hash: string}
     */
    public static function ownerColumns(string $guestHash, ?User $user): array
    {
        return $user === null ? ['guest_hash' => $guestHash] : ['user_id' => $user->id];
    }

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
            'cars_by_type' => 'array',
            'claimed_routes' => 'array',
            'left_early' => 'boolean',
            'finished_at' => 'datetime',
        ];
    }
}
